/**
 * Step 2 of 2 (`bookpay`): "Confirm and pay" sheet, plus the top-up sheet and
 * payment WebView used when the HopeChat balance is short.
 */
import React from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { useColors } from '../../../context/ThemeContext';
import { Button, radius, type } from '../../../ui';
import { PaymentWebViewModal } from '../../PaymentWebViewModal';
import { BottomSheet, KeyValues, RuleLine, StepBar } from './parts';
import type { TopupSheet } from './usePayFlow';

type Pay = ReturnType<typeof import('./usePayFlow').usePayFlow>;

export type PaySummary = {
  who: string;
  when: string;
  total: string;
  /** "HopeChat balance" line values; null while the balance is loading. */
  balanceAfter: string | null;
  short: boolean;
  shortBy: string;
  refundRule: string;
  held: string;
};

export function PaySheet({ pay, sum, terms, onToggleTerms, canPay }: {
  pay: Pay;
  sum: PaySummary;
  terms: boolean;
  onToggleTerms: () => void;
  canPay: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const balanceAfterText = sum.balanceAfter == null ? 'Checking…' : sum.short ? `Add ${sum.shortBy} to book` : sum.balanceAfter;
  return (
    <>
      <BottomSheet visible={pay.payOpen} title="Confirm and pay" onClose={() => !pay.booking && pay.setPayOpen(false)}>
        <StepBar step={2} label="Pay" />
        <KeyValues
          strong="Total"
          rows={[
            ['With', sum.who],
            ['When', sum.when],
            ['Total', sum.total],
            ['Paid from', 'HopeChat balance'],
            ['Balance after', balanceAfterText],
          ]}
        />
        <RuleLine text={sum.held} inset={22} />
        <RuleLine text={sum.refundRule} inset={22} />
        <Pressable
          onPress={onToggleTerms}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: terms }}
          accessibilityLabel="I agree to the Terms of service"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 22, minHeight: 44 }}
        >
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: terms ? c.primaryStrong : c.textTertiary, backgroundColor: terms ? c.primaryStrong : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {terms ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
          </View>
          <Text style={{ flex: 1, fontSize: 13.5, color: c.textSecondary, lineHeight: 19 }}>
            I agree to the <Text style={{ color: c.textPrimary, fontWeight: '700' }}>Terms of service</Text>
          </Text>
        </Pressable>
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <Button
            title={sum.short ? `Top up and pay ${sum.total}` : `Pay ${sum.total}`}
            loading={pay.booking}
            disabled={!canPay || !terms}
            onPress={pay.handleBook}
          />
        </View>
      </BottomSheet>

      <PaymentWebViewModal
        visible={!!pay.webViewUrl}
        url={pay.webViewUrl}
        title="Top Up Wallet"
        matchUrlPrefix={pay.webViewReturnUrlPrefix}
        onClose={() => { pay.setWebViewUrl(null); pay.setWebViewReturnUrlPrefix(null); }}
        onPaymentComplete={pay.onTopupComplete}
      />

      <Modal
        transparent
        animationType="slide"
        visible={!!pay.paymentSheet || pay.topping || pay.confirmingPayment}
        onRequestClose={() => pay.setPaymentSheet(null)}
      >
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={() => pay.setPaymentSheet(null)} accessibilityLabel="Close" />
        <View style={{ backgroundColor: c.cardBg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.surface2, alignSelf: 'center', marginTop: 10, marginBottom: 16 }} />
          {pay.topping || pay.confirmingPayment ? (
            <View style={{ alignItems: 'center', paddingVertical: 32 }}>
              <ActivityIndicator size="large" color={c.primary} />
              <Text style={{ marginTop: 14, color: c.textSecondary, fontSize: 14 }}>
                {pay.confirmingPayment ? 'Confirming payment…' : 'Preparing payment…'}
              </Text>
            </View>
          ) : pay.paymentSheet ? (
            <TopupBody sheet={pay.paymentSheet} onGo={pay.startTopupWebView} onCancel={() => pay.setPaymentSheet(null)} />
          ) : null}
        </View>
      </Modal>
    </>
  );
}

function TopupBody({ sheet, onGo, onCancel }: { sheet: TopupSheet; onGo: () => void; onCancel: () => void }) {
  const c = useColors();
  return (
    <>
      <Text style={[type.title, { color: c.textPrimary, textAlign: 'center', marginBottom: 6 }]}>Add money to book</Text>
      <Text style={{ fontSize: 14, color: c.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 18 }}>
        Your HopeChat balance doesn’t cover this call yet.
      </Text>
      <View style={{ backgroundColor: c.primaryTint, borderRadius: radius.card, padding: 18, alignItems: 'center', marginBottom: 14 }}>
        <Text style={{ fontSize: 12, fontWeight: '600', color: c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8 }}>Amount needed</Text>
        <Text style={{ fontSize: 32, fontWeight: '800', color: c.textPrimary, marginTop: 4 }}>{sheet.amountDisplay}</Text>
      </View>
      <Text style={{ fontSize: 13, color: c.textSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 18 }}>
        You’ll be taken to a secure payment page. Once paid, your booking completes automatically.
      </Text>
      <Button title="Top up wallet and pay" onPress={onGo} />
      <Button variant="plain" title="Cancel" onPress={onCancel} />
    </>
  );
}
