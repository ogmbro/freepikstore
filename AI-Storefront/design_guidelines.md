# Design Guidelines: Premium AI Tools E-Commerce Telegram Bot

## Design Approach
**Selected Approach:** Utility-Focused Design System inspired by modern fintech and e-commerce bots (like Stripe, PayPal bots) with clear information hierarchy and transaction-focused UX.

**Rationale:** This is a transactional platform where clarity, trust, and efficiency are paramount. Users need to quickly understand stock availability, pricing, and make purchases confidently.

## Core Design Principles

### 1. Typography & Message Structure
**Telegram Message Formatting:**
- **Headers:** Use bold + emojis for section headers (e.g., `*🛍️ Available Products*`)
- **Product Info:** Monospace for technical details (credits, email, plan type)
- **Prices:** Bold with currency symbol for emphasis
- **Status Messages:** Italics for confirmations/errors
- **Font Hierarchy:** 
  - Primary info: Bold 
  - Secondary info: Regular 
  - Meta info: Italic
  - Technical data: Monospace

### 2. Button Layout System (Inline Keyboards)

**Primary Actions:** Full-width buttons for main navigation
**Product Display:** 2-column grid for product listings
**Admin Functions:** 3-column grid for quick actions
**Currency/Settings:** 2-column toggles

**Spacing Pattern:** Consistent 1-row gaps between button groups

### 3. Information Architecture

**User Journey Flow:**
```
Start → Currency Selection → Main Menu → [Products/Profile/Support/Deposit]
Products → [Stock View/Custom AI Credits]
Profile → [Balance/Purchase History/Settings]
Support → Issue Category → Ticket Submission
```

**Admin Panel Flow:**
```
Admin Login → Dashboard → [Upload/Stock Management/Pricing/Payments/Users]
Upload → [Single/Bulk Upload] → Validation → Confirmation
```

## Component Library

### A. Message Templates

**Welcome Message:**
- Large branded emoji (🤖 or 🛒)
- Bold welcome text
- Feature bullets (3-4 key benefits)
- Currency selection buttons (2-column)

**Product Listing:**
```
*📦 Available Stock*

Premium+ | 160K Credits
💰 560 BDT ($5.20)
Stock: 12 available
[Buy Now]

Premium | 120K Credits  
💰 360 BDT ($3.35)
Stock: 8 available
[Buy Now]
```

**Transaction Confirmation:**
- ✅ Success emoji
- Bold order number
- Monospace account details
- Support button at bottom

### B. Button Styles

**Primary Actions:** 
- Icon + Text (e.g., "🛒 View Products")
- High contrast labels

**Secondary Actions:**
- Text only
- Supporting info in parentheses

**Destructive Actions:**
- ⚠️ Warning emoji prefix
- Clear consequences stated

### C. Admin Panel (Web-Based)

**Layout System:** 
- Sidebar navigation (240px fixed)
- Main content area with max-width container (1200px)
- Card-based sections with consistent padding (p-6)

**Dashboard Metrics:**
- 4-column grid on desktop, 2-column on tablet, 1-column mobile
- Large numbers (text-4xl) for key stats
- Icon + label + value structure

**Upload Interface:**
- Drag-and-drop zone (min-height: 300px)
- File format validation preview
- Bulk upload: Table view with editable fields
- Single upload: Form with auto-parsing from filename

**Spacing Units:** Tailwind 4, 6, 8, 12 units for consistency

### D. Data Display Patterns

**Stock Management Table:**
- Columns: Email | Plan | Credits | Status | Actions
- Sortable headers
- Inline edit capability
- Bulk selection checkboxes

**User Purchase History:**
- Timeline layout with date separators
- Card per transaction
- Expandable details

**Pricing Matrix:**
- 2-column layout (Plan type | Price per 100K)
- Inline editing with save/cancel
- Real-time preview of calculated prices

## Visual Treatment

**Color Strategy (Deferred):**
- Trust indicators: Success/Error states only
- No brand colors specified yet
- Focus on clarity through typography and spacing

**Icons:**
- Use Telegram's native emoji system exclusively
- Consistent emoji mapping:
  - 🛍️ Products
  - 👤 Profile  
  - 💳 Deposit
  - 🆘 Support
  - ⚙️ Settings
  - 📊 Admin Dashboard

## Accessibility & UX

**Error Handling:**
- Clear, actionable error messages
- "Try Again" and "Contact Support" options always visible
- Never dead-end the user

**Loading States:**
- "⏳ Processing..." messages for operations >2 seconds
- Progress indicators for bulk uploads

**Confirmation Patterns:**
- Double confirmation for destructive actions
- Transaction summaries before payment

**Multilingual Consideration:**
- Design buttons/layouts to accommodate text length variations
- Keep labels concise (max 20 characters)

## Images

**Admin Panel:**
- No hero image needed
- Dashboard uses icon-based metrics
- File upload: Visual dropzone with upload icon illustration

**Telegram Bot:**
- No images in bot messages (Telegram inline keyboards only)
- Optional: Profile pictures for admin verification

---

**Implementation Note:** Prioritize data persistence and transaction integrity. Every state change should be logged locally with timestamps. Design for offline-first admin panel with sync indicators.