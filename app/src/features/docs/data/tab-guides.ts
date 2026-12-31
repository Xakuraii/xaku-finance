import { DocGuide } from "../types";

/**
 * Primary tab guides in exact sidebar order so users can always find help
 * matching the exact tab name they see in the left navigation bar.
 */
export const TAB_GUIDES: DocGuide[] = [
  {
    id: "dashboard",
    group: "tabs",
    title: "Dashboard",
    route: "/app/dashboard",
    subtitle: "Your daily money snapshot across USD and KHR.",
    overview: {
      whatFor: "Shows your total money, period income, expenses, savings pace, budgets, goals, and recent activity on one screen.",
      whyUseful: "Lets you understand your entire financial situation in under 10 seconds without opening every page.",
      whenToUse: "Every morning or after recording new spending to check how much money you can safely spend today.",
    },
    features: [
      { name: "Period Filter (Current / Week / Month / 30D / 90D / YTD / Year / All)", description: "Changes the date range used by the charts and the period deltas shown on all 4 top cards." },
      { name: "Top 4 Summary Cards", description: "Displays Account Balances, Net Worth, Safe-to-Spend, and Daily Allowance alongside live period net, income, spending, and daily average." },
      { name: "Currency Switcher ($ USD / ៛ KHR / USD + KHR)", description: "Switches which currency shows on top. In USD + KHR mode, choose which currency appears first under Settings." },
      { name: "Where Your Money Is", description: "Splits your money into Phone App Account, Physical Card (Outside Phone), and Cash (Manual), showing separate USD & KHR amounts." },
      { name: "Period Cash Flow & Spending Charts", description: "Interactive charts with switchable views (Cash Flow, Asset Trend, Breakdown; Donut, Bars, or Both) and a fixed readout bar so nothing jumps when hovering." },
    ],
    howToUse: [
      { title: "Pick a time period", detail: "Click Current, Week, Month, 30D, 90D, YTD, Year, or All at the top right." },
      { title: "Switch currency view", detail: "Use $ USD, ៛ KHR, or USD + KHR in the top toolbar to see converted totals." },
      { title: "Inspect chart details", detail: "Hover over any bar or slice (or use left/right arrow keys) to read exact amounts in the stable top bar." },
    ],
    examples: [
      {
        title: "Checking if you spent more this week",
        scenario: "You bought groceries and coffee over the last few days and want to check your weekly total.",
        steps: [
          "Open Dashboard and click Week.",
          "Check the Spent value inside the Safe-to-Spend card and the Period Cash Flow chart.",
          "Compare against your Daily Allowance card.",
        ],
        result: "You immediately see total spent this week, your average spent per day, and how many days remain in the current cycle.",
      },
    ],
    understandingResults: [
      "Safe-to-Spend = spendable cash minus pending bills, reserved commitments, and planned savings.",
      "Daily Allowance = remaining flexible budgets divided by the days left in the period.",
      "Positive green numbers mean money came in or you stayed under budget; red numbers mean money went out or you went over.",
    ],
    tips: [
      "Click the exchange rate button (e.g., 1$=4,100៛) in the top bar anytime to adjust the USD ↔ KHR display rate.",
      "Press Ctrl+K from any screen to jump directly to a page or record a transaction.",
    ],
  },
  {
    id: "analytics",
    group: "tabs",
    title: "Analytics",
    route: "/app/analytics",
    subtitle: "Compare periods, track net worth, review reports, and inspect spending habits.",
    overview: {
      whatFor: "Provides deeper charts and period-by-period comparisons beyond the Dashboard summary.",
      whyUseful: "Helps you spot where spending increased, measure savings rate, and export verified CSV/Excel/PDF reports.",
      whenToUse: "At the end of the week or month when reviewing how your habits changed.",
    },
    features: [
      { name: "Compare Tab", description: "Compares This vs Last Month, 30D vs Prior 30D, or YTD vs Last Year with delta badges and a Category Spending Changes chart." },
      { name: "Net Worth Tab", description: "Shows total assets minus liabilities and historical balance snapshots over time." },
      { name: "Safe-to-Spend Tab", description: "Displays the full waterfall formula and lets you manage recurring bills/subscriptions." },
      { name: "Reports Tab", description: "Generates Income vs Expense, Cash Flow Statement, Category Breakdown, Budgets, Savings, and Debts statements with CSV/PDF/Excel export." },
      { name: "Spending & Insights Tabs", description: "Breaks down expenses by #tag or necessity (Essential / Important / Lifestyle / Unplanned) plus 100% local offline insights." },
    ],
    howToUse: [
      { title: "Compare two months", detail: "Open Analytics → Compare and pick This vs Last Month." },
      { title: "Find what increased", detail: "Look at bars pointing right in Category Spending Changes — those categories cost more this period." },
      { title: "Inspect the real receipts", detail: "Click Inspect expenses → to jump straight to filtered expense rows in Transactions." },
    ],
    examples: [
      {
        title: "Finding why your expenses jumped this month",
        scenario: "Your savings rate dropped compared to last month and you want to know why.",
        steps: [
          "Open Analytics → Compare.",
          "Check the Expenses delta badge (e.g., +18.5%).",
          "Read the top bar extending right in Category Spending Changes (e.g., Dining).",
          "Click Inspect expenses → to review those specific entries.",
        ],
        result: "You pinpoint the exact category and transactions responsible instead of guessing.",
      },
    ],
    understandingResults: [
      "In Category Spending Changes, bars to the right (red) mean you spent more than the previous period; bars to the left (green) mean you saved.",
      "Double-Entry Ledger Integrity checks verify that report totals match your real ledger with 0.00 difference.",
    ],
  },
  {
    id: "money",
    group: "tabs",
    title: "Money",
    route: "/app/accounts",
    subtitle: "All your bank apps, physical cards, and cash in one clear total.",
    overview: {
      whatFor: "Tracks every place you keep money — Phone Bank Apps (ABA, Wing, etc.), Physical Cards outside your phone, and Cash in Hand — separately in USD and KHR.",
      whyUseful: "Combines all separate wallets into one accurate Combined Total Money figure while keeping each real balance separate.",
      whenToUse: "When first setting up the app, adding a new bank/wallet, transferring money between your own accounts, or correcting a starting balance.",
    },
    features: [
      { name: "Combined Total Money Card", description: "Sums all your USD and KHR accounts together using your reference exchange rate." },
      { name: "Clickable Location Cards", description: "Click Phone App Account, Physical Card (Outside Phone), or Cash (Manual) to filter the table to just those accounts. Credit card debt is shown separately." },
      { name: "Type Filters & Custom Method", description: "Filter by Phone Bank App, Physical Card, Cash in Hand, Savings & Invest, or Credit Card — and create custom labels of your own." },
      { name: "Add / Spend Money", description: "Quickly add income or record spending directly from Money with a date picker." },
      { name: "Opening Balance & Edit", description: "Enter money you already owned before starting XakuFinance, rename accounts, or move them between locations anytime." },
      { name: "Transfer & Transfers History", description: "Move money between your own accounts (including USD ↔ KHR conversions) without falsely counting it as income or expense." },
      { name: "Delete Account (Strict)", description: "Requires acknowledging any remaining balance and entering a reason so you never remove money by accident. Restorable via Show Archived." },
    ],
    howToUse: [
      { title: "Add your existing money", detail: "Click New Account, pick where it's kept (Phone Bank App / Physical Card / Cash), pick USD or KHR, and enter your Starting Balance." },
      { title: "Add multiple providers", detail: "Create separate accounts for ABA Mobile USD, Wing KHR, ACLEDA Card USD, and Cash Wallet KHR." },
      { title: "Move money between accounts", detail: "Click Transfer when withdrawing ATM cash (ABA → Cash) or exchanging USD to KHR." },
    ],
    examples: [
      {
        title: "Setting up your first real-world wallets",
        scenario: "You already have $500 in ABA Mobile, 200,000 ៛ in Wing, and $80 cash in your pocket.",
        steps: [
          "Create 'ABA Mobile USD' (Phone Bank App, USD, Opening Balance 500.00).",
          "Create 'Wing KHR' (Phone Bank App, KHR, Opening Balance 200000.00).",
          "Create 'Cash Wallet USD' (Cash in Hand, USD, Opening Balance 80.00).",
        ],
        result: "Money displays exact separate balances for each wallet AND combines everything into one total (~$628.78 / ~2,580,000 ៛ at 4,100).",
      },
    ],
    commonMistakes: [
      "Don't record an ATM withdrawal as an Expense — use Transfer so your total money stays accurate!",
      "Don't mark your Emergency Reserve or long-term savings as Available to Spend if you want accurate Safe-to-Spend numbers.",
    ],
  },
  {
    id: "transactions",
    group: "tabs",
    title: "Transactions",
    route: "/app/transactions",
    subtitle: "Record every Spend, Get, Transfer, and split receipt cleanly.",
    overview: {
      whatFor: "Your complete searchable history of every dollar and riel entering, leaving, or moving between accounts.",
      whyUseful: "Every entry updates your Money balances, Budgets, Dashboard, and Analytics automatically.",
      whenToUse: "Whenever you buy something, receive salary/income, split one receipt across categories, or need to fix a mistake.",
    },
    features: [
      { name: "Spend / Get / Transfer Filters", description: "Switch cleanly between All Types, Spend (expense), Get (income), and Transfer." },
      { name: "Account, Category, Status & Date Filters", description: "Narrow results quickly by wallet, category, Completed/Pending/Cancelled status, or date range." },
      { name: "Split Across Categories", description: "Divide one receipt (like a supermarket run) across multiple categories. Use the Item note field (e.g., rice, soap) to remember what each part was for, and click the magic wand icon to fill any remaining balance." },
      { name: "Expandable Split Rows", description: "Click the Split badge directly in the table to view every sub-item without opening the drawer." },
      { name: "Revision History Dropdowns", description: "Click any transaction row to inspect its version history. Expand Show exact changes to see Before → After values." },
      { name: "Strict Delete Button", description: "Deleting a completed transaction requires checking an acknowledgment box warning that connected balances and monthly totals will update." },
    ],
    howToUse: [
      { title: "Record a transaction", detail: "Click Record Transaction (or Record in the top bar), pick Expense, Income, or Transfer, choose your Payment Method (shows live balance!), enter the amount, and save." },
      { title: "Split one receipt", detail: "Check Split across categories, type each amount naturally (no jumping decimals!), add an Item note so you remember what you bought, and make sure remaining equals 0." },
      { title: "Fix or delete safely", detail: "Click a row to Edit Entry with a reason, or click the trash icon to delete (with strict warning for completed rows)." },
    ],
    examples: [
      {
        title: "Splitting a $60 Aeon Mall receipt",
        scenario: "You spent $60 once on your card: $42 on groceries and $18 on soap and shampoo.",
        steps: [
          "Click Record Transaction → Expense → Amount 60.00.",
          "Check Split across categories.",
          "Line 1: Groceries, 42.00, Item note: 'rice & vegetables'.",
          "Line 2: Click the Fill remaining wand icon (fills 18.00), Shopping, Item note: 'soap & shampoo'.",
          "Click Record Transaction.",
        ],
        result: "Your card balance drops by $60.00 once, while Groceries budget gets $42.00 and Shopping gets $18.00.",
      },
    ],
    tips: [
      "What is 'Item note' (Memo) for? It labels each part of a split receipt so weeks later you still know what you actually bought inside that category.",
      "Every transaction date defaults to your local computer timezone so late-night entries stay on the right day.",
    ],
  },
  {
    id: "budgets",
    group: "tabs",
    title: "Budgets",
    route: "/app/budgets",
    subtitle: "Set simple spending limits per category so you never overspend.",
    overview: {
      whatFor: "Lets you give each spending category (Food, Transport, Shopping, etc.) a spending limit for a chosen period.",
      whyUseful: "Every expense you record automatically subtracts from the matching budget bar and warns you before you pass 80% or 100%.",
      whenToUse: "At the start of a week, month, or special trip to plan how much you allow yourself to spend.",
    },
    features: [
      { name: "Multiple Period Types", description: "Create Weekly, Monthly, or Custom periods (use Custom for Daily, Yearly, or trip-specific dates like a 5-day holiday)." },
      { name: "Filter Pills", description: "Filter quickly between All, Weekly, Monthly, Custom / Daily / Yearly, and Past / Closed budgets." },
      { name: "Adjust Limits Anytime", description: "Click Edit on any budget to increase or decrease the limit as your habits or income change." },
      { name: "Positive Rollover", description: "Optionally carry unspent money forward into the next cycle (with an optional cap)." },
      { name: "Flexible vs Fixed", description: "Flexible budgets feed your Daily Allowance on the Dashboard; fixed bills (like rent) can be excluded." },
    ],
    howToUse: [
      { title: "Create a budget", detail: "Click New Budget, name it (e.g., Coffee & Snacks), pick the expense category, enter the limit, and choose Weekly, Monthly, or Custom." },
      { title: "Track automatically", detail: "Record expenses in Transactions — your budget bar updates immediately." },
      { title: "Close or adjust a period", detail: "Click Close Period to lock a finished cycle and roll over leftover money, or Edit to raise/lower the limit." },
    ],
    examples: [
      {
        title: "Controlling monthly food spending",
        scenario: "You want to spend no more than $250/month on Groceries.",
        steps: [
          "Click New Budget → Name: 'Monthly Groceries' → Category: Groceries → Amount: 250.00 USD → Monthly.",
          "Later, record a $50.00 grocery expense in Transactions.",
        ],
        result: "The budget card shows $50.00 spent, $200.00 remaining (20% used), and updates the Dashboard Daily Allowance automatically.",
      },
    ],
    understandingResults: [
      "Green (On Track): under 80% used.",
      "Amber (Near Limit): 80%–100% used — slow down spending.",
      "Red (Over Budget): exceeded 100% — shown in Over-Budget Alerts at the top.",
    ],
  },
  {
    id: "savings",
    group: "tabs",
    title: "Savings",
    route: "/app/savings",
    subtitle: "Set target goals using Piggy Bank, Goal Promise, or Bank Savings.",
    overview: {
      whatFor: "Helps you save toward specific targets (phone, trip, Khmer New Year, emergency buffer) using the method that matches real life.",
      whyUseful: "Tracks Total Saved, Goal Target, Left to Save, and projected completion date across USD and KHR.",
      whenToUse: "Whenever you put money aside for a goal or already have savings waiting before using the app.",
    },
    features: [
      { name: "3 Saving Methods", description: "Choose Goal Promise (money stays in bank/cash), Piggy Bank (cash set aside separately), or Bank Savings (dedicated bank account with optional fee/policy %)." },
      { name: "Funding Source Choice", description: "Choose From money in app (links to existing wallets) or Already saved (direct start) when adding goals you started before installing XakuFinance." },
      { name: "Method Filter Pills", description: "Filter goals by All Methods, Piggy Bank, Goal Promise, or Bank Savings." },
      { name: "Dual-Currency KPI Strip", description: "Shows Total Saved, Goal Target, Left to Save, and Goal Breakdown respecting your USD/KHR preference." },
      { name: "Strict Delete Confirmation", description: "Deleting a goal warns clearly before removing it from active progress (restorable via Archived)." },
    ],
    howToUse: [
      { title: "Create a goal", detail: "Click New Savings Goal, enter a target amount and currency, pick your Saving Method and Funding Source, and save." },
      { title: "Add money over time", detail: "Click Add / Contribute on the goal card whenever you put more cash or bank money toward it." },
      { title: "Track projection", detail: "Select a goal on the left to inspect its timeline chart and recent contributions on the right." },
    ],
    examples: [
      {
        title: "Saving in a cash Piggy Bank vs Bank Goal",
        scenario: "You put 100,000 ៛/month into a physical piggy bank for Khmer New Year, AND keep $1,200 in ABA for a laptop.",
        steps: [
          "Create 'Khmer New Year' → Piggy Bank → KHR → Target 1,000,000.",
          "Create 'New Laptop' → Goal Promise → USD → Target 1,500.",
        ],
        result: "Both appear cleanly in Savings and can be filtered separately with the Piggy Bank / Goal Promise pills.",
      },
    ],
    tips: [
      "If you lose or damage a banknote in a piggy bank, record a negative adjustment note so your tracked total always matches the real cash inside.",
      "For Bank Savings accounts that charge a fee or hold back interest, record the policy % in the goal's Bank Fee field so you remember the real net payout.",
    ],
  },
  {
    id: "borrow-lend",
    group: "tabs",
    title: "Borrow & Lend",
    route: "/app/debts",
    subtitle: "Track money you borrowed AND money friends borrowed from you (0% friendly supported).",
    overview: {
      whatFor: "Tracks both directions: I Borrowed (I Owe) and I Lent (Owed to Me), defaulting to friendly 0% interest loans with no profit.",
      whyUseful: "Never forget who owes you lunch money or how much you still owe family — plus optional bank loan APR & payoff simulation.",
      whenToUse: "Whenever you lend cash to a friend, borrow from family, or pay down a loan installment.",
    },
    features: [
      { name: "All / I Borrowed / I Lent Filters", description: "Switch cleanly between everything, money you owe, and money friends owe you." },
      { name: "0% Friendly Default", description: "New records default to Friend / Family (0% Friendly) so you don't have to fill out bank APR fields." },
      { name: "Record Return vs Record Repayment", description: "When a friend pays you back on a Lent item, Record Return adds the cash back into your chosen receiving account. When you repay a Borrow item, it deducts from your paying account." },
      { name: "Payoff Simulator & Net Position", description: "Top KPI cards show I Owe, Owed to Me, and Net Position in dual currency." },
      { name: "Strict Delete Warning", description: "Removing a record warns clearly before hiding it from active balances (restorable via Archived)." },
    ],
    howToUse: [
      { title: "Record money lent to a friend", detail: "Filter to I Lent, click Add Record (automatically selects Lent!), enter the friend's name and amount, and save." },
      { title: "When they pay you back", detail: "Click Record Return on their card, choose the Receiving Account (e.g., ABA Mobile USD or Cash Wallet), enter the amount returned, and click Confirm Return." },
    ],
    examples: [
      {
        title: "Lending 200,000 ៛ to a friend with 0% interest",
        scenario: "Sokha borrows 200,000 ៛ from you with no interest, and pays back 50,000 ៛ next week.",
        steps: [
          "Click I Lent → Add Record → Name: 'Sokha cash', Amount: 200000, Currency: KHR, Save.",
          "Next week, click Record Return → Receiving Account: Cash Wallet KHR → Principal: 50000 → Confirm Return.",
        ],
        result: "Your Cash Wallet KHR increases by +50,000 ៛, Sokha's card updates to 150,000 ៛ still owed (25% repaid), and Net Position recalculates automatically.",
      },
    ],
  },
  {
    id: "emergency",
    group: "tabs",
    title: "Emergency",
    route: "/app/emergency-fund",
    subtitle: "Measure how many months your safety cash can cover unexpected events.",
    overview: {
      whatFor: "Shows a 3-step safety net: Monthly Essentials, Target Safety Net (e.g., 6 months), and Current Coverage %.",
      whyUseful: "Tells you immediately if you have enough backup money for job loss, medical bills, or urgent repairs.",
      whenToUse: "When setting up your safety target and checking progress once a month.",
    },
    features: [
      { name: "3-Step Dual-Currency Strip", description: "Plainly breaks down Step 1 · Monthly Essentials, Step 2 · Target Safety Net, and Step 3 · Current Coverage." },
      { name: "Configure Target", description: "Pick how many months to cover (3, 6, 9, 12), link a dedicated reserve account or savings goal, and optionally override monthly essentials." },
      { name: "Runway Projection Card", description: "Estimates how long it will take to reach 100% funded based on your monthly saving rate." },
    ],
    howToUse: [
      { title: "Set your target", detail: "Click Configure Target, choose 6 months (common guideline), and link your Emergency Reserve savings account." },
      { title: "Check coverage", detail: "Look at Step 3 · Current Coverage to see your exact funded percentage." },
    ],
    examples: [
      {
        title: "Building a 6-month safety cushion",
        scenario: "Your essential living costs (rent + food + utilities) are $700/month and you have $2,100 saved in Emergency Reserve.",
        steps: [
          "Click Configure Target → Target Months: 6 → Linked Account: Emergency Reserve → Save.",
        ],
        result: "Step 1 shows $700, Step 2 shows $4,200 (6 months), and Step 3 shows 50% funded.",
      },
    ],
  },
  {
    id: "settings",
    group: "tabs",
    title: "Settings",
    route: "/app/settings",
    subtitle: "Language, theme, USD+KHR order, app lock, backups, and data export.",
    overview: {
      whatFor: "Controls how XakuFinance looks, converts currencies, secures your vault, and creates backups.",
      whyUseful: "Everything is stored 100% locally inside an encrypted SQLCipher database — zero cloud tracking.",
      whenToUse: "When changing language (English / ខ្មែរ), theme (Light / Dark / System), primary display currency, exchange rate, PIN lock, or creating a backup.",
    },
    features: [
      { name: "Profile", description: "Display name, Language (English / ខ្មែរ with Kantumruy Pro), timezone, and number formatting." },
      { name: "Workspace", description: "Theme picker (smooth 950ms circular transition), USD+KHR Primary Display Order, USD ↔ KHR reference rate, Categories & Tags manager, and Verify Ledger Balance diagnostics." },
      { name: "Security", description: "Live SQLCipher Vault Health Check and optional PIN/Passphrase App Lock with working idle auto-lock timer." },
      { name: "Backup & Restore", description: "Create local encrypted backups (no passphrase needed for same-device) OR portable passphrase backups (for moving computers), automatic exit safety backup, and Reveal Folder button." },
      { name: "Privacy & Data", description: "Export CSV / Excel / PDF / JSON, view the Data Transparency Map, or safely reset local data." },
    ],
    howToUse: [
      { title: "Make KHR appear on top", detail: "Open Settings → Workspace → USD+KHR Primary Display Order → choose KHR primary, USD below." },
      { title: "Create a backup before big changes", detail: "Open Settings → Backup & Restore → click Create Encrypted Backup (leave passphrase blank for fast same-device backup)." },
    ],
    examples: [
      {
        title: "Enabling a 15-minute PIN auto-lock",
        scenario: "You share your computer and want XakuFinance to lock automatically when you step away.",
        steps: [
          "Open Settings → Security.",
          "Pick Numeric PIN, Auto-Lock Timeout: 15 minutes idle, enter your PIN twice, and click Enable Application Lock.",
        ],
        result: "After 15 minutes with no mouse/keyboard activity, the lock screen automatically protects your financial data.",
      },
    ],
  },
];
