# Manual test guide: HMO Claims (Finance → Claims)

Start with a clean slate: run `docs/claims-reset.sql` first.

> **Key fact:** a claim only picks up a treatment once its bill has been **settled** and the HMO's share recorded. The **service month** is the month it was settled. Anything you settle today lands in **November 2026**, but the "New claim" form defaults to the *previous* month (October). Pick **November 2026** when testing new data.

---

## 0. One-time setup

1. **Setup → HMO → Test Health HMO**
   - Code: `THH`, which becomes the middle of the claim number.
   - Claim submission window: `30` days. This lets you trigger the "late" warning on older lines.
2. **Finance → Price lists → Test Health HMO's price list.** Make sure it has:
   - **Service A**, for example a lab test: on the tariff, co-pay 10%, *does not* need authorization.
   - **Service B**, for example an X-ray or scan: on the tariff, *needs authorization*.
3. **Create 3 test patients**, each with Test Health HMO cover (patient record → Coverage):

| Patient | Membership no. | Eligibility check |
|---|---|---|
| TEST Clean | `THH-0001` | Run it, result **eligible** |
| TEST Noauth | `THH-0002` | Run it, result **eligible** |
| TEST Messy | *leave blank* | **Don't** run it |

---

## 1. Create the treatments (all today)

| # | Patient | What to do | Expected check result in the draft |
|---|---|---|---|
| 1 | TEST Clean | Consultation **with an ICD-11 diagnosis**, order Service A, settle in Finance | ✅ **Ready** |
| 2 | TEST Noauth | Consultation with diagnosis, order Service B, settle **without** an authorization code | ❌ "HMO requires an authorization code" |
| 3 | TEST Messy | Order Service A **without** a consultation/diagnosis, settle it | ❌ "No membership / policy number" + ⚠️ "Not linked to a consultation" + ⚠️ "Eligibility wasn't verified" |
| 4 | TEST Messy | Order Service A **again, same day**, settle it | Also ⚠️ "appears more than once" on both #3 and #4 |
| 5 | TEST Clean | Order Service B, request authorization (Finance → Authorizations), approve it with a code and a **valid-until date in the past**, then settle | ❌ "Authorization expired …" |

Settle #1–#4 now. **Keep one more Service A for TEST Clean unsettled.** You'll use it in step 3.

---

## 2. Build the draft claim

1. Finance → **Claims → New claim**. Pick HMO **Test Health HMO**, month **November 2026**, then **Create draft**.
   - ✅ A toast says `Draft claim CLM-THH-202611-01 created with N line(s)`.
   - ✅ Picking a month with nothing in it shows "No unclaimed charges for this HMO in that month".
2. In the draft, check:
   - **Lines with errors** and **Lines with warnings only** match the table above.
   - Tick **Only lines with issues**. Line #1 disappears.
   - Each amount shows the HMO's share, with **co-pay ₦…** underneath where the patient paid part.
3. Try **New claim** again for the same HMO and month.
   - ✅ It fails, because those lines are already in a claim.

## 3. Edit the draft

1. Settle the extra Service A you kept back.
   - ✅ The draft now shows **New charges not in this claim: 1**. Click **Add them** and the line count goes up.
2. Select line #4 (the duplicate), then **Remove from claim**.
   - ✅ The duplicate warning on #3 goes away.
3. On a line with no membership number, click **Edit line**, enter one, and keep "all of this patient's lines" ticked.
   - ✅ The error clears on every line for that patient.
4. On the line with the expired authorization, click **Edit line** and type a new code.
   - ✅ The "Authorization expired" error clears.
5. On the patient record, click **Verify eligibility** and set **Checked on** to the service date.
   - ✅ An amber note appears under the date. Reopen the claim and "Eligibility wasn't verified" is gone for that patient.
6. **Export CSV** and **Print claim form**.
   - ✅ The file and printout list patient, membership no., diagnosis, auth code and amount.

## 4. Discard and renumber (optional)

1. **Discard draft**.
   - ✅ You're back on the list and the claim has disappeared from it.
2. Create a new claim for the same HMO and month.
   - ✅ It is numbered **`-02`**, because discarded drafts keep their number. That's why you saw `CLM-THH-202610-02` before.

## 5. Submit

1. Click **Submit claim**.
   - ✅ Because line #2 or #5 still has errors, **Mark as submitted** stays disabled until you tick "Submit anyway?". Tick it.
2. Choose **Email**, enter HMO acknowledgement `ACK-TEST-1`, then submit.
   - ✅ Status is **Submitted**, with "0 days ago" and "HMO ref ACK-TEST-1".
   - ✅ The **Remove** and **Add** options are gone.
   - ✅ The **Outstanding from HMOs** table appears, with the total in **0–30 days**.

## 6. Record the HMO's response

Select lines and use the action bar:

| Line | Action | Expected |
|---|---|---|
| #1 | **Paid in full** | Green **Paid**; "Paid by HMO" goes up |
| extra Service A | **Part-paid**, amount = half, note "old tariff" | **Paid**, "paid ₦X (short ₦Y)" in amber |
| #2 | **Rejected**, reason "No authorization" | Red **Rejected**; "Rejected" total goes up |
| #3 | **Queried**, "Send membership card" | Purple **Queried**; list shows "1 queried" |
| #3 | **Query answered** | Back to **Awaiting HMO** |
| #3, #5 | **Paid in full** | — |

- ✅ Once every line is Paid or Rejected, the claim switches to **Closed** by itself.
- ✅ The Outstanding table drops to ₦0 for that HMO and disappears.
- ✅ Part-paid is greyed out unless exactly one line is selected.

## 7. Permissions and isolation (quick)

- Log in as a user **without** Finance add/edit permission. Creating a claim should be refused.
- Log in to another hospital. Dleventh's claims must not show up.
