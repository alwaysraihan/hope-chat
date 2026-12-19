# HopeChat 2.0 screen check

18 December 2026, iPhone 18 Pro simulator, light and dark. Names are the prototype screen ids.

| Result | Screens |
|---|---|
| Fixed in this check | 57 |
| Checked, close match | 156 |
| Checked in an earlier round | 15 |
| Built, simpler than the prototype | 0 |
| Built, not compared on simulator | 6 |
| Built, waits for server | 9 |
| Not compared this round | 25 |
| Not built | 0 |
| **Total** | **268** |

"Close match" means the layout, wording and colours were compared by eye, not pixel by pixel. The app differs from the prototype on purpose in three ways: button pink is darker (readable white text), nothing claims "end-to-end encrypted", and people are named instead of "he" or "she".

Most in-between states were drawn with sample data, not by using the real feature. Every checked screen was seen in light. Most were also seen in dark; not seen in dark: forward, ixsearch, and some group, shop and lock confirm boxes.

"Simpler than the prototype" means the card is there but leaves out some buttons (Reschedule, Cancel, Edit, Open, Share).

"Not compared this round" needs a second phone, a camera, a real order or other people's messages, or was only seen empty or loading. Nobody should count those as checked.

Not tested at all: real calls between two phones, Face ID, shaking the phone, live location, and the Android release build.

## Ads

Server: ads (§17). Sample data in debug only.

| Result | Screens |
|---|---|
| Fixed in this check | adnew1, adnew2, adresults, adreport, adhiddenlist, adnewdone |
| Checked, close match | adchats, adrowmenu, adwhy, adprefs, adnew3, adnew4, adnew5, adhideok, adreported, adstart, adthread |
| Not compared this round | adthreadold |
| Built, not compared on simulator | adbiz |

## Bookings

Booking, paying and cancelling are live. Rules and approval extras need the server (§5, §6).

| Result | Screens |
|---|---|
| Fixed in this check | booked, bookpending |
| Checked, close match | booking, mybookings, bookroom, bookreschedule, bookcancel, bookrate, bkmanager, bkrules, bkrequest, premiumsetup, bkchat |
| Checked in an earlier round | bookcall, bookpay |
| Not compared this round | booknoshow |

## Calls

Live. Not re-tested between two phones.

| Result | Screens |
|---|---|
| Fixed in this check | callaudio, callfailed |
| Checked, close match | callhistory, callconnecting, callreconnect, callperm |
| Not compared this round | callvideo, callincoming |

## Chat extras

Quick replies, Banglish, catch-up, saved, reminders, scheduling work on the phone. Polls, live location and transcripts need more (§15).

| Result | Screens |
|---|---|
| Fixed in this check | ixcatchup, ixquick, ixbanglish |
| Checked, close match | ixpollnew, ixschedpick, ixschedlist, ixmentions, ixmsgmore, ixsaved, ixremind, ixlocshare, ixquickedit, ixlowdata, ixtrans, ixmention, ixlocthread, ixlocstop, ixsearch |
| Built, waits for server | ixpollclose, ixpollthread, ixpollres, ixtranschat, ixvoice |
| Not compared this round | ixremindset, ixsearchmedia |

## Chat lock

Works on the phone. Hiding names in notifications needs an app extension (§13).

| Result | Screens |
|---|---|
| Fixed in this check | lkconfirm, lkmismatch, lkchats |
| Checked, close match | lkintro, lkset, lkbio, lkdone, lkfolder, lkunlock, lkcool, lkmanage, lkforgot, lknotif, lkwrong, lkchange, lkremove, lkreset |
| Not compared this round | lkface |

## Core chat, home and settings

Mostly live.

| Result | Screens |
|---|---|
| Fixed in this check | hcnotifs, forward, hopewish, chithiopen, hcdevice, forgot |
| Checked, close match | chats, chatsreq, newchat, hcofficial, hcofficialinfo, disappearing, newgroup, groupsetup, groupinfo, chithibox, hcstories, hcmenu, hcdevices, hcblocked, hcnotifset, hcstorage, friends, wordeffects, media, msgfailedsheet, blockreport, hcsettings |
| Checked in an earlier round | pageswitch, hcsearch, hopa, hopaon, share, thread, msgactions, replying, attach, voicerec, convinfo, theme, hclogin |
| Not compared this round | camera, shopsheet, productbubble, hcstickers, safetynumber, msgfailed, groupthread, hcstoryview |

## Groups and pins

Roles, rights, requests, log and pins need the server (§11, §12).

| Result | Screens |
|---|---|
| Fixed in this check | grpmembers, grpadminrights, grpperms, grpmembersearch, grpmute, grpmembersmuted, grpinvitecopied, grprequestsdone, grppinned |
| Checked, close match | grpmemberadmin, grpmanage, grpmemberact, grpadmins, grpinvite, grprequests, grplog, grpleaveowner, grppin, grppingroup, grppindenied, grpthreadpins, grppinnedempty, grpremoveconfirm, grpconfirmpromote, grpconfirmdemote, grpmembersremoved, grpslow, grpinviteqr, grpinviteset, grpresetlink, grprequestsempty, grpleave, grpleaveconfirm, grpleft, grppinok, grpdmpinned, grpunpin, grpunpinall |
| Built, waits for server | grpannounce |
| Not compared this round | grpmembersdemoted, grpmsgactions, grppinlimit, grpdmpins |

## Hidden chats

Works on the phone. Same notification limit (§13).

| Result | Screens |
|---|---|
| Fixed in this check | hdcode, hdrevealed, hdsearch |
| Checked, close match | hdintro, hdempty, hdsettings, hdforgot, hdteach, hdtry, hdhidden, hdshake, hdunhide |

## Shop: customer

Server: shop chat, payments (§16). Sample data in debug only.

| Result | Screens |
|---|---|
| Fixed in this check | shcthread, shccarousel, shcoffer, shcplaced, shctrack, shcprice |
| Checked, close match | shccart, shcconsent, shccheckout, shccall, shcproblem, shcadded, shccartempty, shcaskaccess, shccartshared, shcrevoke, shcrevoked, shcpayfail, shcbook, shcreturn, shcreturnsent, shcoos, shcoosnotify |
| Built, waits for server | shcpaybkash |
| Not compared this round | shcorderthread, shcbooked |

## Shop: seller

Server: shop chat (guide §16). Sample data in debug only.

| Result | Screens |
|---|---|
| Fixed in this check | shsinbox, shsthread, shsmenu, shsoffer, shsoffererror, shsorders, shsaway, shscarousel, shscatalogempty |
| Checked, close match | shscustomer, shspicker, shscartreq, shsneworder, shsship, shsrefund, shscall, shscallsched, shsreplies, shsslash, shsinboxempty, shssend, shscartpending, shscartdeclined, shscartview, shsorderdetail, shsreplyedit |
| Built, not compared on simulator | shsoffersent (Share added), shsorderchat (Edit, Open added), shscallinvite (Reschedule, Cancel added), shsshare (system share sheet and Copy), shscalllive (product strip on the video call; not sent to the customer yet) |
| Not compared this round | shscartchat, shsupdates, shsconnected |

## Themes, emoji, effects

Emoji and classic themes work now. New themes, stickers, GIFs and effects need the server (§14).

| Result | Screens |
|---|---|
| Fixed in this check | fxthemes, fxemoji, fxemojisearch, fxstickers, fxgif, fxword, fxreactors, fxwordplay |
| Checked, close match | fxquick, fxstore, fxapply, fxwall, fxbig, fxreactpick, fxwordeid |
| Built, waits for server | fxsend, fxplay |
| Not compared this round | fxapplied |
