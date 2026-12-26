// Levav 28 scenario packs v1 (LEVAV_28_MVP_ROLES.md §4). Draft content for
// owner review (Scenario Studio, L28-007). Every pack is checked by parsePack
// when this module loads, so a broken pack fails the tests, not a learner.
import { parsePack, type Pack } from './scenario.js';
import type { PackId } from './model.js';

const accountantStaff = parsePack({
  id: 'accountant.staff.v1',
  version: 1,
  track: 'accountant',
  levels: ['staff_accountant', 'senior_accountant'],
  title: 'Month-end week at a Lusaka trading company',
  context: 'You work in the accounts team of a trading company in Lusaka. Amounts are in kwacha (ZMW). Month-end close is on Friday.',
  personas: [
    { id: 'mutale', name: 'Mutale', role: 'Accounting manager', relationship: 'superior' },
    { id: 'chanda', name: 'Chanda', role: 'Staff accountant', relationship: 'peer' },
    { id: 'kafue_supplies', name: 'Kafue Office Supplies', role: 'Supplier accounts', relationship: 'supplier' },
  ],
  kpis: [
    { id: 'bank_reconciliation', label: 'Bank reconciliation', description: 'Reconciliations balance, and each difference is traced to a cause.' },
    { id: 'cutoff', label: 'Period cut-off', description: 'Costs are recorded in the period they belong to, with a documented basis.' },
    { id: 'close_planning', label: 'Close planning', description: 'Changes to the close are re-planned and communicated early.' },
    { id: 'review_quality', label: 'Review of colleague work', description: 'Errors found in a colleague\'s work are raised and resolved with them.' },
    { id: 'variance_analysis', label: 'Variance explanation', description: 'Material movements are explained with evidence, not assumption.' },
  ],
  events: [
    {
      id: 'bank_rec',
      day: 1,
      from: 'mutale',
      stimulus: 'The operating account statement closes at K48,250.00 and the ledger at K48,900.00. The statement has a K650.00 service charge that is not in the ledger. Please reconcile before the afternoon review.',
      kpi: 'bank_reconciliation',
      dimensions: ['critical_thinking', 'reliability_execution'],
      options: [
        { id: 'trace_and_post', text: 'Match the statement to the ledger, post the K650.00 charge, and write a reconciliation note.', outcome: 'sound', feedback: 'Tracing every line finds the cause, and posting it with a note leaves an audit trail.' },
        { id: 'adjust_to_statement', text: 'Change the ledger balance to K48,250.00 so it agrees with the bank, and have it ready for the review.', outcome: 'unsound', feedback: 'Forcing the balance hides the cause, so the same gap can return next month without an explanation.' },
        { id: 'report_only', text: 'Tell Mutale there is an unexplained difference of K650.00 and ask how she would like it handled.', outcome: 'partial', feedback: 'Raising the difference is right, but the statement already explains it, so tracing it first would have been faster.' },
      ],
    },
    {
      id: 'late_invoice',
      day: 2,
      from: 'kafue_supplies',
      stimulus: 'Kafue Office Supplies sends an invoice on the 2nd for K3,400.00 of stationery delivered on the 29th of last month. The delivery note is on file. The period is still open.',
      kpi: 'cutoff',
      dimensions: ['professional_discipline', 'critical_thinking'],
      options: [
        { id: 'accrue_in_period', text: 'Accrue the K3,400.00 in last month, and attach the delivery note as support.', outcome: 'sound', feedback: 'The cost belongs to the month of delivery, and the delivery note is the evidence for it.' },
        { id: 'post_next_month', text: 'Post the K3,400.00 in the current month, since that is when the invoice was received.', outcome: 'unsound', feedback: 'Posting it later moves a cost into the wrong period and misstates both months.' },
        { id: 'accrue_no_support', text: 'Accrue the K3,400.00 in last month so the close can go ahead, and leave the explanation for later.', outcome: 'partial', feedback: 'The accrual is correct, but without a recorded basis it cannot be reviewed later.' },
      ],
    },
    {
      id: 'close_moved',
      day: 3,
      from: 'mutale',
      stimulus: 'Mutale tells you the close must finish a day earlier, on Thursday, because the owner is travelling. Two of your close tasks are not yet done.',
      kpi: 'close_planning',
      dimensions: ['adaptability_learning', 'communication'],
      options: [
        { id: 'replan_and_tell', text: 'Re-order the tasks, tell Mutale which one will slip and why, and agree what can wait.', outcome: 'sound', feedback: 'A new plan with an early, honest note about what slips keeps the close under control.' },
        { id: 'work_silently', text: 'Work late tonight and tomorrow to fit both tasks in, and mention it only if something is missed.', outcome: 'unsound', feedback: 'Hiding the risk leaves the manager unable to plan around a task that may not finish.' },
        { id: 'ask_extension', text: 'Tell Mutale that Thursday is too soon for two open tasks, and ask if the close can stay on Friday.', outcome: 'partial', feedback: 'Raising the risk is useful, but a plan that shows the options makes the decision easier.' },
      ],
    },
    {
      id: 'colleague_error',
      day: 4,
      from: 'chanda',
      stimulus: 'While checking Chanda\'s journals you find a K3,200.00 posting to the travel expense code that belongs to fuel. Chanda is in the office and has the supporting invoice.',
      kpi: 'review_quality',
      dimensions: ['collaboration_teamwork', 'professional_discipline'],
      options: [
        { id: 'flag_and_agree', text: 'Show Chanda the posting and the invoice, agree the correction, and check it together.', outcome: 'sound', feedback: 'Showing the evidence and agreeing the fix together corrects the error and builds the review habit.' },
        { id: 'fix_silently', text: 'Move the posting to the fuel code yourself, since it is quick and Chanda is busy.', outcome: 'unsound', feedback: 'The posting is right now. Chanda still needs to see the error, or it can happen again.' },
        { id: 'flag_to_manager_only', text: 'Tell Mutale about the wrong code so that she can take it up with Chanda.', outcome: 'partial', feedback: 'Escalating is reasonable, but a colleague should hear about their own error first.' },
      ],
    },
    {
      id: 'fuel_variance',
      day: 5,
      from: 'mutale',
      stimulus: 'Fuel costs are K41,000.00 this month against K32,000.00 last month. Mutale wants an explanation before the owner meeting.',
      kpi: 'variance_analysis',
      dimensions: ['problem_solving', 'communication'],
      options: [
        { id: 'split_volume_price', text: 'Use the delivery records and price list to show how much is volume and how much is price.', outcome: 'sound', feedback: 'Separating volume from price turns the increase into a cause that can be checked.' },
        { id: 'assume_activity', text: 'Write that fuel costs rose because the vehicles were busier this month, which fits what people have been saying.', outcome: 'unsound', feedback: 'The explanation is not supported by any record, so it would not survive questions at the meeting.' },
        { id: 'numbers_only', text: 'Send Mutale both months\' figures, with the K9,000.00 increase worked out clearly for the meeting.', outcome: 'partial', feedback: 'The figures are right, but the meeting needs the reason for the change.' },
      ],
    },
  ],
});

const accountantHead = parsePack({
  id: 'accountant.head.v1',
  version: 1,
  track: 'accountant',
  levels: ['accounting_manager'],
  title: 'Leading the accounts team through a close',
  context: 'You head the accounts department of a Lusaka trading company, with two accountants reporting to you. You report to the controller and are accountable for the close, the audit and the cash forecast. Amounts are in kwacha (ZMW).',
  personas: [
    { id: 'ruth', name: 'Ruth', role: 'Senior accountant (reports to you)', relationship: 'direct_report' },
    { id: 'chanda', name: 'Chanda', role: 'Staff accountant (reports to you)', relationship: 'direct_report' },
    { id: 'bwalya', name: 'Bwalya', role: 'Sales manager', relationship: 'peer' },
    { id: 'namukolo', name: 'Namukolo', role: 'Operations manager', relationship: 'peer' },
    { id: 'auditor', name: 'Mwila', role: 'External auditor', relationship: 'auditor' },
  ],
  kpis: [
    { id: 'sign_off_control', label: 'Sign-off control', description: 'Reconciliations are signed off only when open items are explained against a clear threshold.' },
    { id: 'integrity_reporting', label: 'Integrity in reporting', description: 'Accounting treatment is never chosen to suit a target, and the basis is stated.' },
    { id: 'audit_readiness', label: 'Audit readiness', description: 'Requests are answered with a named owner, a plan and a date.' },
    { id: 'team_development', label: 'Developing the team', description: 'Errors are used to build the team\'s skills, with the fix and the cause addressed.' },
    { id: 'forecast_quality', label: 'Forecast with assumptions', description: 'A forecast shows the assumptions and what would change it.' },
  ],
  events: [
    {
      id: 'open_item',
      day: 1,
      from: 'ruth',
      stimulus: 'Ruth asks you to sign off the April bank reconciliation. One item of K2,400.00 is still open, and she says it is immaterial and will clear next month.',
      kpi: 'sign_off_control',
      dimensions: ['professional_discipline', 'leadership_readiness'],
      options: [
        { id: 'require_explanation', text: 'Ask Ruth to trace the item and explain it in writing, and agree a limit for open items before you sign.', outcome: 'sound', feedback: 'Requiring an explanation and a clear threshold makes the sign-off decision defensible.' },
        { id: 'sign_off_now', text: 'Sign off now, since K2,400.00 is small against the balance and Ruth knows the account well.', outcome: 'unsound', feedback: 'Signing off an unexplained item without a threshold sets a standard the team will copy.' },
        { id: 'sign_with_followup', text: 'Sign off with a note on the file that Ruth must follow up the open item next month.', outcome: 'partial', feedback: 'A follow-up is useful, but the item should be explained before it is signed off, not after.' },
      ],
    },
    {
      id: 'defer_write_off',
      day: 2,
      from: 'bwalya',
      stimulus: 'Bwalya asks you to delay a K18,000.00 bad-debt write-off until next month, because this month\'s profit would otherwise miss the sales target.',
      kpi: 'integrity_reporting',
      dimensions: ['professional_discipline', 'communication'],
      options: [
        { id: 'refuse_and_explain', text: 'Decline, show him why the debt cannot be collected, and offer to discuss the target with the owner.', outcome: 'sound', feedback: 'Holding the accounting basis and offering a route to the real problem protects the figures.' },
        { id: 'agree_defer', text: 'Agree to move the write-off to next month, since the debt will still be recorded in full.', outcome: 'unsound', feedback: 'Timing a write-off to a target misstates the period and cannot be defended to the auditor.' },
        { id: 'ask_more', text: 'Tell Bwalya you will think it over, and ask him for more background on the customer.', outcome: 'partial', feedback: 'Asking for the facts is sensible, but the basis should be stated, not left open.' },
      ],
    },
    {
      id: 'audit_request',
      day: 3,
      from: 'auditor',
      stimulus: 'The external auditor, Mwila, asks for supporting documents for every supplier payment over K10,000.00 by Friday. Only some are filed.',
      kpi: 'audit_readiness',
      dimensions: ['reliability_execution', 'communication'],
      options: [
        { id: 'owner_plan_date', text: 'Name an owner, check what is missing against the list, and confirm a date for the rest with Mwila.', outcome: 'sound', feedback: 'A named owner, a gap list and a confirmed date turn the request into a plan the auditor can rely on.' },
        { id: 'send_partial_now', text: 'Send Mwila everything that is already filed today, so that she can make a start.', outcome: 'partial', feedback: 'Sending early is helpful, but without the gap list the auditor will still be waiting for items.' },
        { id: 'next_week', text: 'Tell Mwila the team is busy with the close and the documents will be ready some time next week.', outcome: 'unsound', feedback: 'A date without a plan or an owner is a promise the team may not keep.' },
      ],
    },
    {
      id: 'payroll_period',
      day: 4,
      from: 'chanda',
      stimulus: 'Chanda posted the payroll journal to the wrong period. She is upset and asks you to fix it quietly before the auditor sees the ledger.',
      kpi: 'team_development',
      dimensions: ['leadership_readiness', 'contribution_service'],
      options: [
        { id: 'review_and_coach', text: 'Review the entry with Chanda, agree the correction, and check similar journals together.', outcome: 'sound', feedback: 'Reviewing it together corrects the entry and gives Chanda the control that would have caught it.' },
        { id: 'fix_silently', text: 'Correct the entry yourself this evening, and spare Chanda any more worry about it.', outcome: 'unsound', feedback: 'A silent fix removes the learning and leaves the control gap in place.' },
        { id: 'fix_and_tell_only', text: 'Correct the entry, then let Chanda know it is done and which period it belonged to.', outcome: 'partial', feedback: 'Telling Chanda is right, but checking similar entries would show whether the error is isolated.' },
      ],
    },
    {
      id: 'cash_forecast',
      day: 5,
      from: 'namukolo',
      stimulus: 'Namukolo asks for a 13-week cash forecast by Monday. Two large receivables are uncertain, and the owner will decide on stock purchases from it.',
      kpi: 'forecast_quality',
      dimensions: ['communication', 'critical_thinking'],
      options: [
        { id: 'assumptions_and_range', text: 'Present a range for the two receivables, with the assumptions and what each case means for the stock decision.', outcome: 'sound', feedback: 'Stating assumptions and a range lets the owner decide on a realistic basis.' },
        { id: 'optimistic_only', text: 'Present one forecast with both receivables paid on time, since both customers have paid before.', outcome: 'unsound', feedback: 'Showing one optimistic case hides the risk the owner needs to see.' },
        { id: 'wait_for_perfect', text: 'Tell Namukolo the forecast will have to wait until both customers confirm when they will pay.', outcome: 'partial', feedback: 'Certainty will not come in time. A range with stated assumptions is what the decision needs.' },
      ],
    },
  ],
});

const storesStaff = parsePack({
  id: 'stores.staff.v1',
  version: 1,
  track: 'stores',
  levels: ['stores_supervisor'],
  title: 'A busy week in a Lusaka building-supplies stores',
  context: 'You supervise a team in the stores of a building-supplies business in Lusaka. Your stores manager sets the limits. Amounts are in kwacha (ZMW).',
  personas: [
    { id: 'tendai', name: 'Tendai', role: 'Stores manager', relationship: 'superior' },
    { id: 'driver', name: 'Lusaka Builders Supply driver', role: 'Delivery driver', relationship: 'supplier' },
    { id: 'phiri', name: 'Mr Phiri', role: 'Site contractor', relationship: 'client' },
  ],
  kpis: [
    { id: 'count_accuracy', label: 'Count accuracy', description: 'Variances are checked by recount and recorded with counts, not adjusted on assumption.' },
    { id: 'receiving_accuracy', label: 'Receiving accuracy', description: 'Deliveries are checked against the note, and shortfalls are recorded before signing.' },
    { id: 'expiry_control', label: 'Expiry and write-off control', description: 'Expired stock is quarantined, recorded and escalated within the stated limit.' },
    { id: 'cover_planning', label: 'Cover for absence', description: 'Work is reallocated without skipping required checks, and the manager is told.' },
    { id: 'customer_availability', label: 'Availability promised to customers', description: 'Availability is confirmed from the records and the expected arrivals.' },
  ],
  events: [
    {
      id: 'count_gap',
      day: 1,
      from: 'tendai',
      stimulus: 'The system shows 120 cartons of 50kg cement in bin C4. Your count shows 108. Tendai asks for the variance by the end of the shift.',
      kpi: 'count_accuracy',
      dimensions: ['reliability_execution', 'problem_solving'],
      options: [
        { id: 'recount_and_trace', text: 'Recount bin C4 and the bins the stock passed through, record the variance with both counts, and report it.', outcome: 'sound', feedback: 'A recount across the related bins shows whether the gap is a count error or a movement error.' },
        { id: 'adjust_to_count', text: 'Adjust the system to 108, since that is what you counted, and tell Tendai it now agrees.', outcome: 'unsound', feedback: 'Adjusting on one count hides the cause and can turn an error into a permanent record.' },
        { id: 'report_without_recount', text: 'Report the variance of 12 to Tendai now, and recount bin C4 at the next scheduled count.', outcome: 'partial', feedback: 'Reporting is right, but a recount now gives Tendai a cause rather than a number.' },
      ],
    },
    {
      id: 'short_delivery',
      day: 2,
      from: 'driver',
      stimulus: 'The driver has a delivery note for 40 bags of cement and 34 bags on the truck. He asks you to sign so he can leave.',
      kpi: 'receiving_accuracy',
      dimensions: ['reliability_execution', 'professional_discipline'],
      options: [
        { id: 'count_and_note', text: 'Count the bags, write the shortfall of six on the note, and sign for the 34 received.', outcome: 'sound', feedback: 'Signing for what was received and noting the shortfall keeps the stock record and the supplier account accurate.' },
        { id: 'sign_for_40', text: 'Sign for the 40 on the note so the driver can leave, and ask him to bring six more next time.', outcome: 'unsound', feedback: 'Signing for 40 records stock you do not have, and the shortfall becomes your problem.' },
        { id: 'refuse_all', text: 'Refuse the whole delivery and send the driver back, because the note and the truck do not agree.', outcome: 'partial', feedback: 'Refusing keeps the record clean, but taking the 34 bags and noting the shortfall would do that and keep stock moving.' },
      ],
    },
    {
      id: 'expired_stock',
      day: 3,
      from: 'tendai',
      stimulus: 'During the daily check you find 12 units of waterproof sealant past their date. Your write-off limit is K500.00 and the units are worth K780.00 in total.',
      kpi: 'expiry_control',
      dimensions: ['professional_discipline', 'reliability_execution'],
      options: [
        { id: 'quarantine_record_escalate', text: 'Quarantine and record the units, and send Tendai the write-off request with the evidence.', outcome: 'sound', feedback: 'Quarantine, a documented record and escalation above your limit keep the decision with the right person.' },
        { id: 'dispose_quietly', text: 'Throw the 12 units away today so that nobody can sell them by mistake, and clear the shelf.', outcome: 'unsound', feedback: 'Once the units are gone, there is nothing left to support a write-off that is above your limit.' },
        { id: 'quarantine_only', text: 'Move the 12 units to the quarantine area, and deal with the paperwork when the day is quieter.', outcome: 'partial', feedback: 'Quarantine is correct, but the record is what makes the write-off reviewable.' },
      ],
    },
    {
      id: 'absence_receiving',
      day: 4,
      from: 'tendai',
      stimulus: 'Two of your receiving team are absent today and a large delivery of roofing sheets is due at 10:00. Tendai is at the head office until noon.',
      kpi: 'cover_planning',
      dimensions: ['adaptability_learning', 'collaboration_teamwork'],
      options: [
        { id: 'reallocate_and_tell', text: 'Move the most experienced people to receiving, keep every check, and message Tendai the plan.', outcome: 'sound', feedback: 'Reallocating while keeping the checks and telling the manager keeps the delivery safe.' },
        { id: 'unchecked_receiving', text: 'Unload the sheets on time, and leave the usual checks until the full team is back.', outcome: 'unsound', feedback: 'Receiving without checks lets errors into the record unnoticed.' },
        { id: 'reallocate_silently', text: 'Move your most experienced people to receiving, and get on with it while Tendai is in his meeting.', outcome: 'partial', feedback: 'The reallocation is sensible, but the manager needs to know who is covering what.' },
      ],
    },
    {
      id: 'cement_order',
      day: 5,
      from: 'phiri',
      stimulus: 'Mr Phiri, a site contractor, needs 60 bags of cement by 10:00 tomorrow. The system shows 52 bags available, and 8 bags are due on a delivery arriving this afternoon.',
      kpi: 'customer_availability',
      dimensions: ['communication', 'reliability_execution'],
      options: [
        { id: 'confirm_from_records', text: 'Reserve the 52 bags, check when the eight will arrive, and tell Mr Phiri exactly what he can have by 10:00.', outcome: 'sound', feedback: 'Confirming from the records and the expected arrivals gives the customer a promise you can keep.' },
        { id: 'promise_60', text: 'Promise Mr Phiri the full 60 bags for 10:00, since the last eight are due this afternoon.', outcome: 'unsound', feedback: 'Promising stock you do not yet have makes the customer lose trust when it fails.' },
        { id: 'refuse_without_check', text: 'Tell Mr Phiri you do not have 60 bags, and suggest he tries another supplier for this order.', outcome: 'partial', feedback: 'You have 52 bags, and eight more are due today. Checking those first might have kept the order.' },
      ],
    },
  ],
});

const storesHead = parsePack({
  id: 'stores.head.v1',
  version: 1,
  track: 'stores',
  levels: ['stores_manager'],
  title: 'Running the stores at a Lusaka building-supplies business',
  context: 'You manage the stores of a building-supplies business in Lusaka, with supervisors and staff reporting to you. Your approval limit for write-offs is K10,000.00. You are accountable for stock accuracy, customer availability and the audit. Amounts are in kwacha (ZMW).',
  personas: [
    { id: 'mwansa', name: 'Mwansa', role: 'Stores supervisor (reports to you)', relationship: 'direct_report' },
    { id: 'bwalya', name: 'Bwalya', role: 'Sales manager', relationship: 'peer' },
    { id: 'supplier_rep', name: 'Copperbelt Steel rep', role: 'Supplier sales representative', relationship: 'supplier' },
    { id: 'auditor', name: 'Mwila', role: 'Stock auditor', relationship: 'auditor' },
  ],
  kpis: [
    { id: 'write_off_control', label: 'Write-off control', description: 'Write-offs are checked against evidence, and any amount above the limit is escalated with documents.' },
    { id: 'stock_protection', label: 'Protecting customer orders', description: 'Stock committed to customers is protected, and any change is recorded and communicated.' },
    { id: 'audit_response', label: 'Root cause and corrective plan', description: 'Variances are traced to causes by location and time, with an owner and a date.' },
    { id: 'team_compliance', label: 'Team count compliance', description: 'Compliance is understood through its causes before targets or consequences are set.' },
    { id: 'supplier_terms', label: 'Supplier terms and capacity', description: 'Terms are accepted only after checking storage and cash.' },
  ],
  events: [
    {
      id: 'write_off_request',
      day: 1,
      from: 'mwansa',
      stimulus: 'Mwansa asks you to approve a K15,000.00 write-off for water-damaged roofing sheets. The damage report and photos are attached. Your limit is K10,000.00.',
      kpi: 'write_off_control',
      dimensions: ['leadership_readiness', 'professional_discipline'],
      options: [
        { id: 'inspect_and_escalate', text: 'Inspect the sheets against the report, then send it to the approver with your recommendation.', outcome: 'sound', feedback: 'Checking the evidence and escalating above your limit with a recommendation keeps the control with the right approver.' },
        { id: 'approve_now', text: 'Approve the write-off today, since the damage report and photos are both attached.', outcome: 'unsound', feedback: 'Approving above your limit without checking the damage bypasses the control you are responsible for.' },
        { id: 'decline_unseen', text: 'Decline the write-off, since it is above your limit, and send the request back to Mwansa.', outcome: 'partial', feedback: 'Declining may be right, but you should see the damage before deciding on it.' },
      ],
    },
    {
      id: 'promo_stock',
      day: 2,
      from: 'bwalya',
      stimulus: 'Bwalya asks you to release 200 units of a steel mesh held for a regular customer, so the promotion can start tomorrow. The regular customer\'s delivery is due in three days.',
      kpi: 'stock_protection',
      dimensions: ['collaboration_teamwork', 'leadership_readiness'],
      options: [
        { id: 'split_and_record', text: 'Offer Bwalya only what the regular customer can spare, record it, and tell them both.', outcome: 'sound', feedback: 'A split that protects committed orders, recorded and communicated, serves sales without breaking a customer promise.' },
        { id: 'release_silently', text: 'Release the 200 units so the promotion can start, and reorder before the customer\'s delivery is due.', outcome: 'unsound', feedback: 'That stock was promised to a regular customer. If the reorder is late, the promise is broken.' },
        { id: 'refuse_outright', text: 'Tell Bwalya the units are held for a regular customer and cannot be released.', outcome: 'partial', feedback: 'Protecting the customer is right, but offering an alternative keeps sales working with you.' },
      ],
    },
    {
      id: 'audit_variance',
      day: 3,
      from: 'auditor',
      stimulus: 'The stock auditor, Mwila, finds a 5% variance over three months on a fast-moving paint line. She asks for the root cause and a corrective plan by month-end.',
      kpi: 'audit_response',
      dimensions: ['problem_solving', 'reliability_execution'],
      options: [
        { id: 'trace_by_location', text: 'Break the variance down by location, shift and movement, then give each fix an owner and a date.', outcome: 'sound', feedback: 'Tracing the variance by location and time shows where it starts, and an owner and date make the plan real.' },
        { id: 'blame_count_team', text: 'Tell Mwila the count team has been making mistakes on that line, and that you will speak to them.', outcome: 'unsound', feedback: 'Blaming a team without evidence will not survive the audit and damages the team.' },
        { id: 'full_recount_promise', text: 'Promise Mwila a full recount of the paint line, with the new figures ready by month-end.', outcome: 'partial', feedback: 'A recount may be needed, but the root cause should come first so the recount tests the right thing.' },
      ],
    },
    {
      id: 'count_compliance',
      day: 4,
      from: 'mwansa',
      stimulus: 'Count compliance for your team fell to 70% of planned counts this month. Mwansa suggests a fine for missed counts.',
      kpi: 'team_compliance',
      dimensions: ['leadership_readiness', 'contribution_service'],
      options: [
        { id: 'find_causes', text: 'Ask the team what is getting in the way of counts, then agree a weekly target with them.', outcome: 'sound', feedback: 'Understanding why counts were missed lets you set a target the team can meet and see whether it works.' },
        { id: 'fine_team', text: 'Agree to a small fine for each missed count, so the team can see that counts matter.', outcome: 'unsound', feedback: 'A fine before the causes are known punishes the symptom and damages trust.' },
        { id: 'target_only', text: 'Set the team a target of 95% of planned counts, and check the figure with them every week.', outcome: 'partial', feedback: 'A clear target helps, but without the causes it may be impossible for the team to meet.' },
      ],
    },
    {
      id: 'bulk_discount',
      day: 5,
      from: 'supplier_rep',
      stimulus: 'The Copperbelt Steel representative offers a 6% early-payment discount on a bulk order of steel that needs more space than the stores have free this month.',
      kpi: 'supplier_terms',
      dimensions: ['critical_thinking', 'leadership_readiness'],
      options: [
        { id: 'check_space_and_cash', text: 'Check the storage space and the cash timing, then decide and record why.', outcome: 'sound', feedback: 'Checking space and cash before deciding keeps the discount from creating a storage or cash problem.' },
        { id: 'accept_now', text: 'Accept the offer now while the 6% is available, and arrange extra space before the steel arrives.', outcome: 'unsound', feedback: 'Accepting without checking space risks damage, loss and an unpaid bill.' },
        { id: 'accept_staggered_unchecked', text: 'Accept the offer on condition that the steel comes in smaller deliveries over the month.', outcome: 'partial', feedback: 'Staggering is a good idea, but the space check is what proves it works.' },
      ],
    },
  ],
});

/** Every pack, keyed by its id. Each pack has already passed parsePack. */
export const PACKS: Record<PackId, Pack> = {
  'accountant.staff.v1': accountantStaff,
  'accountant.head.v1': accountantHead,
  'stores.staff.v1': storesStaff,
  'stores.head.v1': storesHead,
};
