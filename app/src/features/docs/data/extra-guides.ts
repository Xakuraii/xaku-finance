import { DocGuide } from "../types";

export const EXTRA_GUIDES: DocGuide[] = [
  {
    id: "getting-started",
    group: "guides",
    title: "Getting Started (5 Minutes)",
    subtitle: "Your first 4 steps from empty app to complete clarity.",
    overview: {
      whatFor: "Quick-start checklist for brand-new users.",
      whyUseful: "Gets all your real money, daily spending, and targets configured accurately in just a few minutes.",
      whenToUse: "Right after opening XakuFinance for the first time.",
    },
    features: [
      { name: "Step 1 — Add your wallets in Money", description: "Create accounts for your Phone Bank Apps (ABA, Wing), Physical Cards, and Cash in Hand in both USD and KHR with their real starting balances." },
      { name: "Step 2 — Check your USD ↔ KHR rate", description: "Click the rate button (1$=4,100៛) in the top bar or Settings → Workspace to set today's rate." },
      { name: "Step 3 — Record your first expense & income", description: "Click Record in the top bar, choose the Payment Method, and save." },
      { name: "Step 4 — Set 1 Budget & 1 Savings Goal", description: "Add a Food budget and one target goal so Dashboard KPIs and Safe-to-Spend light up." },
    ],
    howToUse: [
      { title: "Add real balances first", detail: "Always start in Money so every later transaction deducts from accurate starting balances." },
      { title: "Create a backup once configured", detail: "Go to Settings → Backup & Restore and save one encrypted backup zip." },
    ],
    examples: [
      {
        title: "First 5-minute setup",
        scenario: "Starting fresh on Monday morning with ABA ($300), Cash KHR (120,000 ៛), and a $5 coffee.",
        steps: [
          "Open Money → add ABA Mobile USD (300.00) and Cash Wallet KHR (120000.00).",
          "Click Record → Expense → 'Morning Coffee' → 5.00 USD from ABA Mobile USD.",
          "Open Dashboard to see updated total (~$324.27) and cash flow.",
        ],
        result: "Everything stays mathematically balanced from day one.",
      },
    ],
  },
  {
    id: "workflows",
    group: "guides",
    title: "Multi-Tab Workflows",
    subtitle: "How Money, Transactions, Budgets, Savings, and Analytics connect.",
    overview: {
      whatFor: "Shows the big picture of how actions in one tab automatically update every other tab.",
      whyUseful: "Prevents duplicate entry and keeps every balance trustworthy.",
      whenToUse: "Whenever you're unsure which tab to use for a specific real-life event.",
    },
    features: [],
    howToUse: [
      { title: "Use Money for setup & transfers", detail: "New bank/card/cash accounts, starting balances, and moving money between your own wallets." },
      { title: "Use Transactions for daily life", detail: "Buying food, paying bills, receiving salary, splitting receipts, or fixing mistakes." },
      { title: "Use Borrow & Lend for people & loans", detail: "Money friends owe you (0% friendly) or money you owe others." },
      { title: "Use Analytics to review & export", detail: "Compare months, inspect category changes, and export CSV/Excel/PDF statements." },
    ],
    examples: [],
    table: {
      headers: ["Real-Life Action", "Use This Tab", "What Updates Automatically"],
      rows: [
        ["Buy groceries ($25 cash)", "Transactions → Spend", "Cash balance, Groceries budget, Dashboard, Analytics"],
        ["ATM withdrawal ($100 ABA → Cash)", "Money → Transfer", "ABA -$100, Cash +$100, Total money unchanged"],
        ["Lend $20 to a friend", "Borrow & Lend → I Lent", "Net Position & Owed to Me card"],
        ["Friend returns $20 into ABA", "Borrow & Lend → Record Return", "ABA +$20, Friend owed drops to $0"],
        ["Check if spending rose vs last month", "Analytics → Compare", "Side-by-side chart & category diff bars"],
      ],
    },
  },
  {
    id: "shortcuts-faq",
    group: "guides",
    title: "Shortcuts, Concepts & FAQ",
    subtitle: "Keyboard shortcuts, privacy guarantees, and common questions.",
    overview: {
      whatFor: "Quick reference for power shortcuts and common beginner questions.",
      whyUseful: "Saves clicks and clarifies how local encryption and double-entry accounting protect your numbers.",
      whenToUse: "Anytime you have a quick question.",
    },
    features: [
      { name: "Ctrl + K", description: "Opens Quick Jump to navigate to any tab, record a transaction, import CSV, or edit categories." },
      { name: "Arrow Left / Right on charts", description: "Steps through bars or points cleanly using your keyboard." },
      { name: "Esc", description: "Closes dialogs, drawers, rate popover, and command palette." },
    ],
    howToUse: [],
    examples: [],
    understandingResults: [
      "Where is my data stored? 100% locally on your computer inside an encrypted SQLCipher database — never uploaded to a cloud server.",
      "Why does deleting a completed transaction show a warning? Because every account balance, budget bar, and monthly report is calculated directly from real transactions. Removing one reverses its effect across connected months.",
      "Why do USD and KHR show together? Underlying balances stay fixed in their native currency (USD stays USD, KHR stays KHR). Only the combined display summary uses your exchange rate.",
    ],
  },
];
