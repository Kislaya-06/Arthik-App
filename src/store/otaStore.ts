import { create } from 'zustand';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { OtaUpdateInfo } from '../components/OtaUpdateModal';

export type OtaStatus = 'idle' | 'checking' | 'available' | 'upToDate';

interface OtaState {
  visible: boolean;
  status: OtaStatus;
  info: OtaUpdateInfo | null;
  isDownloading: boolean;
  downloadText: string;
  error: string | null;
  showUpdateModal: (info?: OtaUpdateInfo, status?: OtaStatus) => void;
  hideUpdateModal: () => void;
  applyUpdate: () => Promise<void>;
  checkForUpdates: () => Promise<void>;
  checkStatusFromProfile: () => Promise<void>;
}

const resolveOtaInfo = (manifest?: any): OtaUpdateInfo => {
  const ota = (manifest?.extra?.expoClient?.extra || manifest?.extra || Constants.expoConfig?.extra)?.otaUpdate;
  return {
    version: ota?.version || manifest?.runtimeVersion || Constants.expoConfig?.version || '2.1.0',
    title: ota?.title || 'Clearer Ledger, Truer Insights',
    highlights: Array.isArray(ota?.highlights) && ota.highlights.length > 0
      ? ota.highlights
      : [
          'Insights is the same in Budget Mode and Pure Mode: old weeks and months keep their own budget, "safe" is only what you can spend now, Cash Flow counts a budget on the day you get it, and the tiles never change places',
          'Insights tells the truth about old months: no over budget for months without a budget, no budget money from before you joined, and the right days left after the app was open overnight',
          'The Ledger is easier to read: tap a person to see their expenses and payments in one list, and settle from the button at the bottom',
          'Safer offline and past days: deleted or edited entries no longer come back, a past expense uses the budget of its own day, deleted Gullak deposits stay deleted, and a late bank SMS is not logged twice',
          'Switching your budget is simpler: choose when it starts, how much the first days get, and where the money left goes. Cancel any time before it starts',
          'Changed your budget in the middle of a week or month? Insights now shows each budget on its own, and Home no longer says over budget by mistake',
          'Home: see what is in your Gullak, and recent transactions show the date under each amount. Savings history says "No budget" for Pure Mode days. The card stays the same size on All, Daily, Weekly and Monthly. Words in the switches are bigger',
          'Add Transaction: the note is in the details card, "Enter an amount" opens the keypad, your usual category comes first and the payment way follows your last one for it',
          'Categories: move all entries to another category before deleting one, and Save is always at the bottom',
          'Budget and switch sheets are simpler. Sign-in shows a problem under the field, names can be 30 characters, and the first slides show real features',
          'Plain words everywhere: no more brackets, arrows or technical words in budget changes, popups, notifications and help',
          'Automatic Logging uses plainer words, shorter setup steps and quick category buttons in review. Unsaved entries open as a list you can retry or discard one by one',
          'Clearer Insights: a dashed line shows your daily budget on the weekly chart, every category opens with its last 6 months and your average, and your year story has a drawing on every page',
          'Notifications are calmer: a dot only on money alerts, Gullak savings fold into one row with the total, an over-budget alert shows the amount of now and opens that day, and Clear all can be undone',
          'Ledger is cleaner: people sit together in one card, and the bar shows only after some money has come back',
          'Simpler Savings: the Gullak card matches the Home card and shows what you saved and deposited this month, history is red only when money left your Gullak and loads as you scroll, and the deposit and Not enough balance sheets are cleaner with bigger keys',
          'Steadier screen: after a slow moment, popups, switches, rings and swiped rows no longer vanish or show an old state. Small screens fit better, and Paid via shows above the keypad',
          'Adding is clearer: Save says what is missing. A detail page says where the money came from in one line and keeps its buttons at the bottom',
          'History is easier to read: the time sits under each name, a month button jumps to older months, and search and filters show a total',
          'Calmer Home: a one-line greeting, a matching Pure Mode card, and no zero rows in details',
          'Insights match Home: a past day the app never counted no longer adds its budget, so past Insights totals can be lower',
          'Same words everywhere: the app now says budget, balance and Gullak, big amounts show the rupee sign in one style, and tab headers line up',
          'Insights in tiles: every tab is shorter, with the same facts as small number tiles, rings and bars. Expense Detail shows the name and amount first, and Add Transaction shows your categories in two rows',
          'Clearer Insights and Home: the safe daily amount now counts your budget only, and it says so when you are over budget. Largest purchase shows its name, and Home says what is left so far while Insights says what is left for the full week or month',
          'History filters: the new button next to search finds entries by type, amount, date and how you paid',
          'Slide to confirm: Gullak deposits, money paid back and budget type changes now need a slide, so a stray tap cannot move money',
          'Insights at a glance: a bright coral top card fills up as you use your budget, tiles show one key number each in clear colours, and the Monthly tab has a new calendar that shows your costliest days. Add Transaction shows how much budget is left while you type, and Savings is shorter',
          'Richer colours in Dark and AMOLED: tiles and cards are easier to tell apart, and the background comes to rest after 6 seconds to save battery',
          'Smoother delete in History: after a swipe, Delete now fills the row with red, slides it out and folds it away, with a 5-second Undo bar instead of a popup. Popups and sheets also open without any bounce',
          'Cleaner, easier look: stronger grey text, shorter labels, new icons, a dark icon on a soft colour, with the category shown on every entry, and simpler Home, Savings, History and Insights screens in Light, Dark and AMOLED. The Home card now shows what is left, spent and your budget once each',
          'Custom date range: on Insights, tap the calendar icon at the top to pick any start and end date and see what you spent, in which categories, and how it compares with the days just before. Fixed: tapping Others, spends with no category, now opens them',
          'Tidier Tab Bar in Pure Mode: the green highlight now has the same space on its sides as above and below it, and the + button is now as tall as the tab bar',
          'Automatic Logging for everyone: every account, new or old, can now use it. It stays off until you turn it on from Profile, Automatic Logging. Help, email screens and the log out message now correctly say it uses bank SMS and bank emails, not payment app notifications',
          'Matching Savings Numbers: a week or month\'s savings now show on the day it ended on every screen, recaps count only finished days, and chart totals and the discipline score handle rupees and paise correctly',
          'Truer Insights Charts: yearly and monthly charts and the discipline score now use the budget you really had on each day, so changing your budget or switching to Pure Mode no longer changes your past',
          'Simpler Gullak: leftover budget goes to Gullak whenever a budget ends or you carry it forward, switching to Pure Mode and back is clearer, there is no paused allowance, a 7+ day break asks you what to count, and some Gullak calculations are fixed, and you get a note if your number changes',
          'Faster Adding & A Quick Tour: press and hold + to add a recent spend again in one tap, Add picks the category you usually use at this time, spending is shown in plain colour, only money coming in is green, "Others" has its own grey ₹ icon, and a short tour shows you what is new. You can skip it any time',
          'New Insights: see where your month is heading and how long your money lasts, when your Gullak hits its next milestone, your no-spend days, small spends that add up, when in the day you spend, your top places, money shared with friends, where Gullak money came from, your best month, and a tap-through story of your year',
          'Fairer Insights & Streaks: Insights no longer count your daily allowance for days you were in Pure Mode or had it paused, each day uses the amount you had set that day, your best streak now changes when you add or edit spending on a past day, and the switch on the purple Savings card is white when on',
          'A Cleaner Add Transaction: the screen is calmer and better ordered, with date, split and note together in one neat card, the amount you type shows in red for spending and green for income, every category has its own coloured icon, and the button shows exactly what you will save, like "Save ₹250". Fixed: the Save button always keeps its size, and "Yes, always" for transfers between your own accounts now works, it asks for a short note to remember',
          'Same-Size Buttons & Tidier Lists: Buttons now come in three fixed sizes by role, big at the bottom of pages and sheets, medium in popups and cards, small for pills like Change and See More, notification times no longer repeat the day heading, quiet savings days say "Nothing spent", and the tab bar comes back when you reach the end of a list',
          'Small Touches: Category pills fade softly at the edges, the first category chip on Add Transaction no longer looks shaded, and the empty Ledger shows a button to add an expense to split',
          'Cleaner Details, Switches & Alerts: Expense details show Edit and Delete once at the bottom, switches fill with colour instead of saying ON / OFF, the spending chart uses spend colours, daily Gullak savings in your notifications fold into one row you can open, and Insights says "last week" instead of "prev week"',
          'A Calmer, Clearer Home: The spending ring now shows your real number, like 184% when you spend more than your budget, the card says each thing once, and "Available" replaces "Income" for your budget money, and the ring no longer replays every time you come back. Savings and Insights keep their bright purple and coral cards',
          'Smarter Automatic Logging: Undo right from the notification, categories learned from your own entries, alerts without an account number logged when you have one account at that bank, a weekly summary, names for your accounts, easy steps to keep it running on Xiaomi, OPPO, vivo and Samsung phones, your own note when you review, empty keeps the payee name, and review buttons like "Not a transaction" that work on the first tap',
          'Only Your Real Bank Accounts: Automatic Logging no longer lists extra accounts made up from mutual fund, insurance or bill messages that mention your account, and a bank that writes from two names, like slice, now shows once. See an account that isn\'t yours? Tap "Not my account" to hide it for good',
          'Tidier Savings & Notifications: Your savings history is now grouped by week with each week\'s total, and notifications are grouped into Today, Yesterday, This week and earlier. Insights no longer repeats "nothing spent" four times on a quiet week, and Profile settings are now in clear groups. Savings badges use the app\'s own icons instead of emoji, and the amount keypad is calmer so the Save button stands out. Home shows one offline message at a time, and History rows show the time instead of repeating the date. Finished weeks show what you really spent per day, and the offline notice no longer covers the top of the screen',
          'Clearer Money Text: Amounts with paise always show two digits, like ₹13,834.50, and spending exactly your budget now says "budget is used up" instead of "₹0 over". The help button next to Gullak is now a calm green "i" instead of an orange "!"',
          'A Living Streak Flame: Your savings streak now has a real fire, like an animated emoji: its flames lick and dance, little sparks of flame break off the top, and it grows a little bigger with every day you keep it going, and the Savings history filter no longer flickers when you open the tab',
          'Cleaner Forms & Help: Add Transaction fields all look the same, FAQs are laid out like a help centre, and names, notes and amounts are never cut off',
          'A Nicer Ledger: See at a glance how much each friend has paid back, with clear Owes you and Settled groups and a bigger Settle all button',
          'Easier to Read in Light Mode: Amounts, links, labels and error messages now use deeper green and coral, so they are clear on a white screen',
          'Snappier After Every Save: Less work happens in the background when you add or edit money, so the app stays smooth even with years of history',
          'Cleaner, More Consistent Look: Page titles are now centred and sit at the same height on every screen, empty screens share one friendly design, every back, popup and close button has the same size and feel, every tap gives instant feedback, and the red Delete buttons are easier to read in dark mode',
          'Opens Fast, Even Offline: The app now opens from the data saved on your phone, so it starts quickly on any network and keeps working without internet',
          'Budget Mode Starts Properly: When you switch Smart Budget & Gullak back on, your daily budget now starts right away on the first day with auto-save on, instead of showing ₹0',
          'Nothing Lost Offline: Budget changes, Gullak deposits and categories you save offline now always reach the server',
          'Self-Transfers Offline: Remembered transfer notes now work without internet',
          'Full Text, No More ...: Names, notes, titles and buttons now wrap or shrink to fit instead of being cut off',
          'Clear Error Messages: Short, simple messages instead of technical text',
          'Tactile Saves: A soft success buzz when you save an expense, deposit to Gullak or update your budget',
          'Safe Daily Spending Pace Precision: Today is now accurately counted as an active day in Weekly and Monthly Insights',
          'Insights Briefing Dock: Unified dual-tile financial summary for Safe Daily Pace and Auto-Saved Gullak with instant one-tap navigation to Savings',
          'History Gesture Polish: Eliminated button underlay blink during screen transitions for buttery-smooth swipe-to-delete',
          'Split an expense with a friend and see exactly what they owe you',
          'When a friend pays you back, it is no longer counted as income',
          'Safer Sign-In, App Lock & Alerts: sign-in links now work only with a one-time code, App Lock stays on after opening the app and covers open sheets, notification Undo and category buttons wait until you unlock, Log Out clears your notifications, and emails that only say "Paytm" or "CRED" go to Review instead of being logged',
        ],
  };
};

export const useOtaStore = create<OtaState>((set, get) => ({
  visible: false,
  status: 'idle',
  info: null,
  isDownloading: false,
  downloadText: 'Downloading update...',
  error: null,

  showUpdateModal: (info, status = 'available') => set({
    visible: true,
    status,
    info: info || resolveOtaInfo(),
    isDownloading: false,
    error: null,
  }),

  hideUpdateModal: () => {
    if (!get().isDownloading) set({ visible: false, error: null });
  },

  applyUpdate: async () => {
    try {
      set({ isDownloading: true, downloadText: 'Downloading update...', error: null });
      if (!__DEV__ && Updates.isEnabled) {
        await Updates.fetchUpdateAsync();
        set({ downloadText: 'Restarting Arthik...' });
        await Updates.reloadAsync();
      } else {
        await new Promise((r) => setTimeout(r, 1000));
        set({ downloadText: 'Restarting Arthik...' });
        await new Promise((r) => setTimeout(r, 800));
        set({ visible: false, isDownloading: false });
      }
    } catch {
      set({ isDownloading: false, error: 'Could not apply update. Please check connection and try again.' });
    }
  },

  checkForUpdates: async () => {
    if (__DEV__ || !Updates.isEnabled) return;
    try {
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        set({
          visible: true,
          status: 'available',
          info: resolveOtaInfo(update.manifest),
          isDownloading: false,
          error: null,
        });
      } else {
        set({ status: 'upToDate' });
      }
    } catch (e) {
      if (__DEV__) console.log('Update check failed:', e);
    }
  },

  checkStatusFromProfile: async () => {
    if (get().isDownloading || get().status === 'checking') return;

    set({ status: 'checking', error: null });

    if (!Updates.isEnabled) {
      set({
        visible: true,
        status: 'upToDate',
        info: resolveOtaInfo(),
        isDownloading: false,
        error: null,
      });
      return;
    }

    try {
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        set({
          visible: true,
          status: 'available',
          info: resolveOtaInfo(update.manifest),
          isDownloading: false,
          error: null,
        });
      } else {
        set({
          visible: true,
          status: 'upToDate',
          info: resolveOtaInfo(),
          isDownloading: false,
          error: null,
        });
      }
    } catch (e) {
      if (__DEV__) console.log('Update check failed:', e);
      set({
        visible: true,
        status: 'upToDate',
        info: resolveOtaInfo(),
        isDownloading: false,
        error: null,
      });
    }
  },
}));
