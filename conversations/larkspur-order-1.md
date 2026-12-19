# Discovery for order larkspur-order-1 (Larkspur Pantry)

Run: 01a28eac-68df-7110-832b-650c75fb395a

Request: Customers write to us to skip, pause, cancel, change addresses, swap meals and complain about missing or spoiled items. Build a box desk that handles these tickets end to end in our systems and keeps the kitchen and accounts right. Talk to the team.

People: Róisín · Customer care lead (roisin, customer-care-lead); Declan · Kitchen operations (declan, kitchen-operations); Aoife · Accounts (aoife, accounts); Tomás · Office accounts (tomas, account-manager)

## Q1 to Róisín · Customer care lead (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q2 to Róisín · Customer care lead (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q3 to Róisín · Customer care lead (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q4 to Declan · Kitchen operations (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q5 to Declan · Kitchen operations (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q6 to Declan · Kitchen operations (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q7 to Aoife · Accounts (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** Ask me about refunds, credits or invoices.

## Q8 to Aoife · Accounts (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** Ask me about refunds, credits or invoices.

## Q9 to Aoife · Accounts (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** Ask me about refunds, credits or invoices.

## Q10 to Tomás · Office accounts (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** I look after our office customers. What would you like to know?

## Q11 to Tomás · Office accounts (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** At 09:00: Subscription numbers grew again after the spring menu went out.

## Q12 to Tomás · Office accounts (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** I look after our office customers. What would you like to know?

## Q13 to Declan · Kitchen operations (round 1: Cutoffs decide whether a change reaches the kitchen; vague timing breaks packing., asked by model)

**Q:** What is the exact kitchen cutoff time for skips, pauses and meal swaps, and does it differ by delivery day or postcode?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q14 to Declan · Kitchen operations (round 1: Scheduled locks and late tickets affect what the kitchen actually packs., asked by model)

**Q:** Which scheduled jobs lock the box plan each week, and what time do they run? What happens to tickets that arrive after the lock?

**A:** We pack three delivery days a week: Tuesday, Thursday and Saturday.

## Q15 to Declan · Kitchen operations (round 1: Complaint evidence rules determine what the desk can approve without a person., asked by model)

**Q:** For missing or spoiled item complaints, what proof do you need (photo, batch, time), and within how many hours must it arrive?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q16 to Aoife · Accounts (round 1: Approval limits set the boundary between automatic handling and human review., asked by model)

**Q:** What refund or credit amount can customer care approve alone, and above what amount must you or a manager sign off? Give exact figures.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q17 to Aoife · Accounts (round 1: Billing timing and credit rules drive invoice accuracy for every change., asked by model)

**Q:** When are customers billed, and how are pauses, skips and cancellations after a billing run credited? Give the exact day and the credit method.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q18 to Róisín · Customer care lead (round 1: Human-handoff triggers define the edge cases the software must never decide., asked by model)

**Q:** Which cases must always go to a person, such as allergies, legal complaints, or repeat failures? List the exact trigger for each, such as count or amount.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q19 to Róisín · Customer care lead (round 1: Duplicate and outage handling prevents double changes and missed customers., asked by model)

**Q:** How do you detect duplicate tickets or an outage, such as a failed email feed? Who is told, and how fast?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q20 to Tomás · Office accounts (round 1: Office accounts have separate invoicing and approval paths the desk must follow., asked by model)

**Q:** How do office accounts differ from household subscriptions for skips, address changes and invoices? Give the exact rules and who approves them.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q21 to Declan · Kitchen operations (round 2: Lock job timing is missing; cutoffs given but not the lock job., asked by model)

**Q:** What exact time does the weekly packing-plan lock run for Tuesday, Thursday and Saturday boxes, and what happens to changes arriving after it?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q22 to Declan · Kitchen operations (round 2: Your earlier answer skipped the proof and deadline; both are needed., asked by model)

**Q:** For missing or spoiled item complaints, what proof is needed (photo, batch code, delivery time), and within how many hours must it arrive?

**A:** We pack three delivery days a week: Tuesday, Thursday and Saturday.

## Q23 to Aoife · Accounts (round 2: Approval limit figure was not given; needed to route payments correctly., asked by model)

**Q:** What is the largest refund or credit customer care can approve alone, in pounds, and who signs off above that figure?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q24 to Aoife · Accounts (round 2: Billing day and post-run credit method were not stated., asked by model)

**Q:** On which day and time does the billing run happen, and how are skips, pauses and cancellations credited if made after it?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q25 to Róisín · Customer care lead (round 2: Routing triggers were described vaguely; exact counts and amounts are needed., asked by model)

**Q:** What exact numbers send a ticket to a person: complaints per customer in a set period, refund amount, or any allergy mention? Give each threshold.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q26 to Róisín · Customer care lead (round 2: Duplicate merge rule and outage alert timing are both incomplete., asked by model)

**Q:** How do you spot duplicate tickets (time window, matching fields), and when the email feed fails, who gets told and within how many minutes?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q27 to Tomás · Office accounts (round 2: Approval scope and response window for office orders are unclear., asked by model)

**Q:** Beyond refunds, which office- order actions need your approval (skips, pauses, address changes, swaps), and how long do you have to respond before it escalates?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q28 to Róisín · Customer care lead (round 2: Recent changes are needed; the outdated 48-hour page suggests more drift., asked by model)

**Q:** Which customer-facing rules or wording changed in the last three months, such as the 48-hour cutoff page, and what did each change from and to?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q29 to Aoife · Accounts (round 3: Approval limit never answered; needed to route money moves correctly., asked by model)

**Q:** What is the largest refund or credit customer care can approve alone, in pounds? Who signs off above that amount?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q30 to Aoife · Accounts (round 3: Billing-run timing and post-run credit method still unknown., asked by model)

**Q:** What day and time does the billing run happen? Are skips, pauses and cancellations made after it credited, and how?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q31 to Declan · Kitchen operations (round 3: Cutoffs given, but the lock job's run time is missing., asked by model)

**Q:** What time does the weekly packing-plan lock job run for each delivery day? Does it run before or after the 18:00 cutoff?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q32 to Declan · Kitchen operations (round 3: Complaint proof and deadline were not answered; needed for validation., asked by model)

**Q:** For missing or spoiled item complaints, what proof is required (photo, batch code, delivery time), and within how many hours after delivery?

**A:** We pack three delivery days a week: Tuesday, Thursday and Saturday.

## Q33 to Róisín · Customer care lead (round 3: Escalation thresholds are still generic; need exact numbers., asked by model)

**Q:** Give exact triggers for a person: complaints per customer per period, refund amount in pounds, and whether any allergy mention escalates.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q34 to Róisín · Customer care lead (round 3: Duplicate rules and outage alert timing were not given., asked by model)

**Q:** How do you detect duplicate tickets (time window, matching fields)? If the email feed fails, who is told and within how many minutes?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q35 to Róisín · Customer care lead (round 3: Recent changes and message writing style remain unspecified., asked by model)

**Q:** Which customer-facing rules or wording changed in the last three months? For each, give the old text, new text, and the reply tone to use.

**A:** Sign replies 'The Larkspur Pantry team' and keep them short and warm.

## Q36 to Tomás · Office accounts (round 3: Office approval scope and escalation window still unclear., asked by model)

**Q:** Beyond refunds, which office- actions need your approval (skips, pauses, address changes, swaps)? How many hours before a request escalates?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q37 to Aoife · Accounts (round 4: Asked three times; approval threshold still unknown., asked by model)

**Q:** What is the exact pound limit for customer care to approve a refund or credit alone, and who signs off above it?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q38 to Aoife · Accounts (round 4: Last answer was off-topic; billing timing unconfirmed., asked by model)

**Q:** What day and time does the billing run happen, and how are skips, pauses and cancellations credited if made after it?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q39 to Declan · Kitchen operations (round 4: Asked twice; proof rules and deadline still missing., asked by model)

**Q:** For missing or spoiled items, what proof is required (photo, batch code, delivery time), and within how many hours after delivery?

**A:** We pack three delivery days a week: Tuesday, Thursday and Saturday.

## Q40 to Declan · Kitchen operations (round 4: Cutoff times given, but lock job timing and handling not., asked by model)

**Q:** What time does the weekly packing-plan lock job run for each delivery day, and what happens to tickets that arrive after it?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q41 to Róisín · Customer care lead (round 4: Thresholds never given; escalation rules undefined., asked by model)

**Q:** Which exact triggers send a ticket to a person: complaints per customer per period, refund amount in pounds, or any allergy mention?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q42 to Róisín · Customer care lead (round 4: Merge rule given, but no window, fields or outage timing., asked by model)

**Q:** How do you detect duplicate tickets (time window, matching fields)? If the email feed fails, who is told and within how many minutes?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q43 to Róisín · Customer care lead (round 4: Outdated 48-hour page noted; full change list missing., asked by model)

**Q:** Which customer-facing rules or wording changed in the last three months? For each, give the old text and the new text.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q44 to Tomás · Office accounts (round 4: Approval required, but escalation window and cover unknown., asked by model)

**Q:** How many hours can an office- request wait for your approval in #office-orders before it escalates, and who covers when you are away?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q45 to Declan · Kitchen operations (round 5: Proof rules and deadline were never answered; needed before any refund decision., asked by model)

**Q:** For missing or spoiled item complaints, what proof is required: photo, batch code, delivery time? Within how many hours after delivery must it arrive?

**A:** We pack three delivery days a week: Tuesday, Thursday and Saturday.

## Q46 to Declan · Kitchen operations (round 5: Lock timing relative to cutoff is still unclear; affects which week a change lands in., asked by model)

**Q:** What exact clock time does the weekly packing-plan lock job run for Tuesday, Thursday and Saturday boxes? Does it run before or after the 18:00 cutoff?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q47 to Aoife · Accounts (round 5: The pound limit and approver were never given; a repeated non-answer., asked by model)

**Q:** What is the largest refund or credit, in pounds, customer care can approve alone? Who signs off above that amount, and how many hours do they have to respond?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q48 to Aoife · Accounts (round 5: Previous answer described refunds trends, not the billing run or credit method., asked by model)

**Q:** What exact day and time does the billing run happen? If a skip, pause or cancellation comes after it, is the credit applied to the next box or refunded to the card?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q49 to Róisín · Customer care lead (round 5: Escalation thresholds are still vague; 'a few are complaints' gives no numbers., asked by model)

**Q:** Name the exact triggers that send a ticket to a person: number of complaints per customer in how many days, refund amount in pounds, and does any allergy word always escalate?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q50 to Róisín · Customer care lead (round 5: Duplicate window and outage alert timing are missing; both are needed to design safeguards., asked by model)

**Q:** How do you detect a duplicate ticket: what time window in hours and which fields must match? If the email feed fails, who is told and within how many minutes?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q51 to Róisín · Customer care lead (round 5: Recent wording changes were never listed; replies could quote outdated policy., asked by model)

**Q:** List each customer-facing rule or wording changed in the last three months. For each, give the old text and the new text, apart from the 48-hour cutoff page already covered.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q52 to Tomás · Office accounts (round 5: Escalation deadline and backup approver for office orders are still unknown., asked by model)

**Q:** How many hours can an office- request wait for your approval in #office-orders before it escalates, and who approves office- requests when you are away?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q53 to Aoife · Accounts (round 6: Refund limit never given; answers repeat the missing-items rule instead., asked by model)

**Q:** What exact pound limit lets customer care approve a refund or credit alone? Who signs off above it, and within how many hours must they respond?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q54 to Aoife · Accounts (round 6: Billing time answer was garbled; credit method after the run still unknown., asked by model)

**Q:** On which weekday and clock time does the billing run happen? If a skip, pause or cancel comes after it, is the credit applied to the next box or refunded to the card?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q55 to Declan · Kitchen operations (round 6: Lock job time still unknown; cutoff answers repeat without the job time., asked by model)

**Q:** What clock time does the weekly packing-plan lock job run for Tuesday, Thursday and Saturday boxes? Does it run before or after the 18:00 cutoff?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q56 to Declan · Kitchen operations (round 6: Proof and complaint deadline never answered; reply repeats delivery days., asked by model)

**Q:** For missing or spoiled items, which proof is required (photo, batch code, delivery time), and within how many hours after delivery must it arrive?

**A:** We pack three delivery days a week: Tuesday, Thursday and Saturday.
