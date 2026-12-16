# Auto-matching review

## High priority: wrong matches can go unnoticed

1. **The job picks an invoice even without clear evidence.** In a tie, invoice order alone decides which supplier appears to have been paid.

   *Example:* Swapping two 240 € invoices due on 15 May switched the match from Bureau Vallée to Lyreco.

2. **The job never checks for an existing match before saving.** It can silently undo a customer's correction.

   *Example:* In a test, the job switched the 240 € payment back to Bureau Vallée after a manual correction to Lyreco.

3. **Several payments can share one invoice.** A duplicate charge may go unnoticed because both payments look accounted for.

   *Example:* The job linked two 360 € debits, on 11 and 12 August, to a single 360 € OVH invoice.

4. **The job treats incoming and outgoing payments alike.** Money received from a customer can make a supplier's invoice look paid.

   *Example:* The job matched 450 € received from a customer on 15 April to Imprimerie Dupont's 450 € invoice.

5. **The date check depends on the time zone.** The job can accept payments beyond the three-day limit and reject invoices due exactly 30 days after payment.

   *Example:* In the Paris time zone, the job matched a 19 March payment to an Atlassian invoice due on 15 March.

## Medium priority: extra work and delays

6. **Rounding errors can make equal amounts look different.** Customers have to match those payments by hand.

   *Example:* A 615.40 € payment failed to match invoice `CBC-117` for 512.83 € plus 102.57 € in VAT.

7. **The job reloads every invoice for each transaction.** Companies with long invoice histories wait longer for their payments to be matched.

   *Example:* The job fetched the same 35,017 invoices 1,200 times, transferring over 42 million rows for one company.

## Low priority today: the company number is fixed

8. **The job inserts the company number (SIREN) directly into SQL.** Accepting user input here would risk SQL injection and could let someone change which company the job updates.

   *Hypothetical example:* A future import form could let a customer manipulate the SIREN field to run matching on another company's accounts.

## Trade-offs and next steps

### What I left out

I did not add rules for supplier aliases. The bank label and invoice both show `F-2026-00117`. The bank lists `OVH SAS`, but the invoice lists `OVHcloud`. I left that payment unmatched.

I save each match separately to keep the SQL simple. This costs one database call per match. A failed write does not undo earlier matches.

### Questions for the product team

I only match `Booked` transactions to `ToPay` invoices. Can an invoice marked `Paid` still need a bank match? Should we support partial payments?

### What I'd build next

I'd show customers the payment and invoice side by side. They could compare the supplier names and confirm or reject the suggested match.
