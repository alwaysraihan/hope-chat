/**
 * Step 2 of booking: wallet balance, createBooking, and the top-up detour when
 * the balance is short. Logic moved unchanged from the old BookCallScreen.
 */
import { useEffect, useState } from 'react';
import {
  createBooking,
  createWalletTopupCheckout,
  fetchWalletBalanceUSD,
  waitForWalletTopup,
} from '../../../services/premiumCallService';
import { formatBookingCardMessage, scheduleBookingNotifications } from '../../../services/bookingNotifications';
import { getOrCreatePeerChat, sendHopenityChatMessage } from '../../../services/chatService';
import { setBookingForChat } from '../../../services/bookingChatMap';
import { convertFromUSD } from '../../../utils/currency';
import { Toast } from '../../Toast';

export type TopupSheet = { checkoutUrl: string; amountDisplay: string; returnUrlPrefix: string | null };

type Args = {
  token: string | null | undefined;
  targetUserId: string;
  targetName: string;
  callType: 'single' | 'group';
  topic: string;
  note: string;
  durationMinutes: number | null;
  scheduledAt: Date | null;
  totalPriceUSD: number | null;
  currency: string;
  /** Called with the new booking once it is saved. */
  onBooked: (bookingId: number) => void;
};

export function usePayFlow(a: Args) {
  const [payOpen, setPayOpen] = useState(false);
  const [booking, setBooking] = useState(false);
  const [balanceUSD, setBalanceUSD] = useState<number | null>(null);
  const [paymentSheet, setPaymentSheet] = useState<TopupSheet | null>(null);
  const [topping, setTopping] = useState(false);
  // USD the pending top-up needs to cover: drives the post-payment wait.
  const [pendingTopupUSD, setPendingTopupUSD] = useState<number | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [webViewUrl, setWebViewUrl] = useState<string | null>(null);
  const [webViewReturnUrlPrefix, setWebViewReturnUrlPrefix] = useState<string | null>(null);

  const { token } = a;
  useEffect(() => {
    if (!token) return;
    fetchWalletBalanceUSD(token).then(setBalanceUSD).catch(() => {});
  }, [token, payOpen]);

  const handleBook = async (): Promise<void> => {
    const { scheduledAt, durationMinutes, targetUserId, targetName } = a;
    if (!token || !scheduledAt || !durationMinutes) return;
    setBooking(true);
    const scheduledAtIso = scheduledAt.toISOString();
    const result = await createBooking({
      calleeId: targetUserId,
      durationMinutes,
      scheduledAt: scheduledAtIso,
      isHopeWish: false,
      callerNote: a.note.trim() || undefined,
      topic: a.topic.trim() || undefined,
      callType: a.callType,
    }, token);
    setBooking(false);

    if (result.ok) {
      scheduleBookingNotifications({
        bookingId: result.bookingId, isHopeWish: false, scheduledAt: scheduledAtIso, durationMinutes, peerName: targetName,
      });
      const rawChatId = result.chatThreadId
        ? String(result.chatThreadId)
        : await getOrCreatePeerChat(targetUserId, token);
      if (rawChatId) {
        // Persist chat→booking link so the inbox restores booking context later.
        setBookingForChat(rawChatId, result.bookingId);
        const card = formatBookingCardMessage({
          bookingId: result.bookingId, isHopeWish: false, scheduledAt: scheduledAtIso, durationMinutes,
          totalAmount: result.totalAmount, peerName: targetName,
        });
        sendHopenityChatMessage(rawChatId, card, token).catch(() => {});
      }
      setPayOpen(false);
      a.onBooked(result.bookingId);
      return;
    }

    if (result.insufficientBalance) {
      setTopping(true);
      const requiredUSD = result.requiredUSD ?? a.totalPriceUSD ?? 0;
      const amountDisplay = convertFromUSD(requiredUSD, a.currency).display;
      const checkout = await createWalletTopupCheckout(requiredUSD, token);
      setTopping(false);
      if (checkout) {
        setPendingTopupUSD(requiredUSD);
        setPaymentSheet({ checkoutUrl: checkout.checkoutUrl, amountDisplay, returnUrlPrefix: checkout.returnUrlPrefix });
      } else {
        Toast.error('Could not open payment. Please top up your wallet from the app settings.');
      }
      return;
    }
    Toast.error(result.message ?? 'Could not complete booking. Please try again.');
  };

  const onTopupComplete = async () => {
    setWebViewUrl(null);
    setWebViewReturnUrlPrefix(null);
    const required = pendingTopupUSD;
    setPendingTopupUSD(null);
    if (required == null || !token) {
      Toast.success('Payment complete! You can now retry booking.');
      return;
    }
    // PayStation redirects back before the wallet is credited: wait for it.
    setConfirmingPayment(true);
    const credited = await waitForWalletTopup(required, token);
    setConfirmingPayment(false);
    if (!credited) {
      Toast.info("Payment received. We're still confirming it. Try booking again in a moment.");
      return;
    }
    Toast.success('Wallet topped up. Completing your booking…');
    await handleBook();
  };

  const startTopupWebView = () => {
    if (!paymentSheet) return;
    setWebViewUrl(paymentSheet.checkoutUrl);
    setWebViewReturnUrlPrefix(paymentSheet.returnUrlPrefix);
    setPaymentSheet(null);
  };

  return {
    payOpen, setPayOpen, booking, balanceUSD, paymentSheet, setPaymentSheet, topping, confirmingPayment,
    webViewUrl, setWebViewUrl, webViewReturnUrlPrefix, setWebViewReturnUrlPrefix,
    handleBook, onTopupComplete, startTopupWebView,
  };
}
