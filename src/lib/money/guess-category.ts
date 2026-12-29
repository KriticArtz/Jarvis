import type { CategoryKey } from "./categories";

/**
 * A first guess at a category from a statement description (pure). Used for
 * imported rows, which arrive without one. It's only a starting point: every
 * imported entry can be recategorized, and anything unclear is "Other"
 * (or "Income" for money in), never something more specific than we know.
 */

const RULES: [RegExp, CategoryKey][] = [
  [/\b(payment thank you|autopay payment|card payment|credit card payment|cc payment|payment received)\b/, "credit_card_payment"],
  [/\b(transfer|xfer|zelle|venmo|cash app|paypal transfer|to savings|from savings|internal)\b/, "transfer"],
  [/\b(payroll|salary|direct dep|direct deposit|paycheck|wages|interest paid|interest earned|dividend)\b/, "income"],
  [/\b(mortgage|student loan|navient|nelnet|sallie mae|auto loan|car loan|loan payment)\b/, "loan_payments"],
  [/\b(rent|landlord|apartment|property mgmt|hoa)\b/, "housing"],
  [/\b(electric|power|energy|water|gas co|utility|utilities|comcast|xfinity|verizon|at&t|att|t-mobile|tmobile|spectrum|internet|phone bill|pg&e|duke energy|con ed)\b/, "utilities"],
  [/\b(grocery|groceries|supermarket|whole foods|trader joe|safeway|kroger|aldi|publix|wegmans|heb|h-e-b|costco|sam's club|food lion|giant|stop & shop|sprouts|lidl|tesco|sainsbury)\b/, "groceries"],
  [/\b(restaurant|cafe|coffee|starbucks|dunkin|mcdonald|burger|pizza|chipotle|taco|sushi|grill|bar|pub|bistro|diner|doordash|uber eats|ubereats|grubhub|postmates|deliveroo|subway|wendy|chick-fil-a|panera|kitchen|bakery)\b/, "dining"],
  [/\b(netflix|spotify|hulu|disney|hbo|youtube|apple music|prime video|paramount|peacock|cinema|theater|theatre|movie|steam|playstation|xbox|nintendo|ticketmaster|concert)\b/, "entertainment"],
  [/\b(uber|lyft|taxi|shell|exxon|chevron|bp|mobil|fuel|gas station|parking|toll|transit|metro|mta|bart|train|bus|car wash|autozone|jiffy)\b/, "transportation"],
  [/\b(airline|airlines|delta|united|american air|southwest|jetblue|airbnb|hotel|marriott|hilton|hyatt|expedia|booking\.com|vrbo)\b/, "travel"],
  [/\b(pharmacy|cvs|walgreens|rite aid|doctor|clinic|hospital|dental|dentist|medical|optometr|health)\b/, "health"],
  [/\b(gym|fitness|planet fitness|equinox|peloton|salon|barber|spa|nails|sephora|ulta)\b/, "personal_care"],
  [/\b(insurance|geico|state farm|progressive|allstate|lawyer|accountant|cleaning|laundry|dry clean)\b/, "services"],
  [/\b(home depot|lowe's|lowes|ikea|hardware|furniture|wayfair)\b/, "home"],
  [/\b(fee|overdraft|service charge|atm|interest charge|late charge)\b/, "fees"],
  [/\b(irs|tax|donation|charity|church|gofundme)\b/, "giving_taxes"],
  [/\b(amazon|amzn|target|walmart|best buy|ebay|etsy|apple\.com|apple store|nike|zara|h&m|shop|store|mall)\b/, "shopping"],
];

export function guessCategory(description: string, amount: number): CategoryKey {
  const d = ` ${description.toLowerCase()} `;
  for (const [re, cat] of RULES) {
    if (!re.test(d)) continue;
    // Money in that matches a spending rule is a refund: keep the spending category so it nets out.
    if (cat === "income" && amount < 0) continue;
    return cat;
  }
  return amount > 0 ? "income" : "other";
}
