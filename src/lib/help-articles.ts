import type { Database } from "@/integrations/supabase/database.types";

type Article = Database["public"]["Tables"]["help_articles"]["Row"];
// Public help remains available when its optional editorial table is absent.
const entries = [
  ["Booking", "How do I request a rental?", "Open a listing, choose your dates, and submit a request with your verified account. Track approval and payment in your renter account.", "እንዴት ኪራይ መጠየቅ እችላለሁ?", "ዝርዝሩን ይክፈቱ፣ ቀኖቹን ይምረጡ እና በተረጋገጠ መለያዎ ጥያቄ ያስገቡ። ፈቃድና ክፍያን በመለያዎ ይከታተሉ።"],
  ["Cancellation", "Where are cancellation and refund terms?", "Read the listing's cancellation policy and your agreement before signing. Ask the owner to specify deadlines, fees, and refund conditions if they are missing. Do not sign terms you do not understand.", "የስረዛና የተመላሽ ውሎች የት ይገኛሉ?", "ከመፈረምዎ በፊት የዝርዝሩን የስረዛ ፖሊሲና ውል ያንብቡ። የጊዜ ገደብ፣ ክፍያ ወይም የተመላሽ ውል ካልተገለጸ ባለቤቱን ይጠይቁ።"],
  ["Payment", "When should I pay?", "Follow the payment instructions for your approved booking. Always inspect the rental and confirm the other party's details before sending money. Keep payment references in your account.", "መቼ መክፈል አለብኝ?", "ለተፈቀደ ኪራይዎ የክፍያ መመሪያዎችን ይከተሉ። ገንዘብ ከመላክዎ በፊት ኪራዩንና የሌላኛውን ወገን መረጃ ያረጋግጡ።"],
  ["Verification", "What does an identity badge mean?", "The badge confirms identity verification, not ownership or the condition of a rental. Check the listing and agreement separately.", "የማንነት ማረጋገጫ ምልክት ምን ማለት ነው?", "ምልክቱ ማንነትን ያረጋግጣል፤ የንብረት ባለቤትነትን ወይም ሁኔታን አያረጋግጥም።"],
  ["Listing", "How do I list a rental?", "Use an owner account, add accurate photos, the rental price, availability, and clear terms. Submit the listing for review and track its status in your owner account.", "እንዴት ኪራይ መዘርዘር እችላለሁ?", "የባለቤት መለያ ይጠቀሙ፣ ትክክለኛ ፎቶዎች፣ ዋጋና ግልጽ ውሎችን ያክሉ። ለግምገማ ያስገቡና ሁኔታውን ይከታተሉ።"],
  ["Account", "What happens to rentals I save before signing in?", "Saved rentals on this device are merged into your account after you sign in. You can then access your favorites from other devices.", "ከመግባቴ በፊት ያስቀመጥኳቸው ኪራዮች ምን ይሆናሉ?", "በዚህ መሣሪያ ያስቀመጧቸው ኪራዮች ከገቡ በኋላ ወደ መለያዎ ይጨመራሉ። በሌሎች መሣሪያዎች ማግኘት ይችላሉ።"],
] as const;
export const builtInHelpArticles: Article[] = entries.map(([category, question, answer, question_am, answer_am], index) => ({ id: `help-${index + 1}`, category, question, answer, question_am, answer_am, published: true, sort: index, created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z" }));
