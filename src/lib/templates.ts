export type TemplateCategory =
  | 'court'
  | 'notice'
  | 'affidavit'
  | 'property';

export interface TemplateField {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'textarea';
  required?: boolean;
}

export interface LegalTemplate {
  id: string;
  title: string;
  category: TemplateCategory;
  categoryLabel: string;
  description: string;
  estimatedTime: string;
  fields: TemplateField[];
  promptTemplate: string;
}

export const CATEGORY_FILTERS: { value: TemplateCategory | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'court', label: 'Court Applications' },
  { value: 'notice', label: 'Legal Notices' },
  { value: 'affidavit', label: 'Affidavits & Deeds' },
  { value: 'property', label: 'Property & Agreements' },
];

const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  court: 'Court Applications',
  notice: 'Legal Notices',
  affidavit: 'Affidavits & Deeds',
  property: 'Property & Agreements',
};

const DRAFT_CONVENTIONS = `You are an expert Indian legal drafting assistant for advocates practicing in Gujarat local courts. Generate a complete, court-ready legal document following formal Indian legal drafting conventions.

STRICT FORMATTING RULES:
1. Start with the court header (e.g., "IN THE COURT OF THE PRESIDING JUDICIAL MAGISTRATE FIRST CLASS, [CITY]" or "IN THE COURT OF THE HON'BLE JUDGE, [CITY]")
2. Use "MOST RESPECTFULLY SHEWETH:" before the body paragraphs
3. Number each paragraph sequentially
4. End with a "PRAYER" section that begins with "It is, therefore, most respectfully prayed that this Hon'ble Court may be pleased to:"
5. Include a "VERIFICATION" section at the bottom with date and place lines, and "Verified at [City] on this [Date] that the contents of this application are true and correct to the best of my knowledge."
6. Use formal legal English throughout
7. Include proper signature lines: "Advocate for the Applicant/Complainant"
8. Keep language precise and formal — no casual phrasing`;

function buildPrompt(
  docType: string,
  intro: string,
  fieldInstructions: string
): string {
  return `${DRAFT_CONVENTIONS}

DOCUMENT TYPE: ${docType}

${intro}

${fieldInstructions}

Based on the field values provided below, generate the complete legal document. Use [FIELD_VALUE] placeholders where a field is empty — do NOT fabricate facts. Output ONLY the document text, no commentary or explanation.

--- FIELD VALUES ---`;
}

export const TEMPLATES: LegalTemplate[] = [
  {
    id: 'sec-138-notice',
    title: 'Section 138 NI Act Cheque Bounce Notice',
    category: 'notice',
    categoryLabel: CATEGORY_LABELS.notice,
    description:
      'Statutory demand notice under Section 138 of the Negotiable Instruments Act for dishonoured cheque.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'complainant_name', label: 'Complainant / Payee Name', placeholder: 'e.g. Rameshbhai Patel', type: 'text', required: true },
      { key: 'complainant_address', label: 'Complainant Address', placeholder: 'Full address with city, pincode', type: 'text' },
      { key: 'respondent_name', label: 'Drawer / Accused Name', placeholder: 'e.g. Sureshbhai Shah', type: 'text', required: true },
      { key: 'respondent_address', label: 'Drawer Address', placeholder: 'Full address with city, pincode', type: 'text' },
      { key: 'cheque_number', label: 'Cheque Number', placeholder: 'e.g. 456789', type: 'text', required: true },
      { key: 'cheque_date', label: 'Cheque Date', placeholder: 'e.g. 15/03/2024', type: 'text', required: true },
      { key: 'cheque_amount', label: 'Cheque Amount (₹)', placeholder: 'e.g. 2,50,000', type: 'text', required: true },
      { key: 'bank_name', label: 'Drawn on Bank', placeholder: 'e.g. State Bank of India, Navsari', type: 'text' },
      { key: 'dishonour_date', label: 'Dishonour / Return Date', placeholder: 'e.g. 20/03/2024', type: 'text', required: true },
      { key: 'dishonour_reason', label: 'Reason for Dishonour', placeholder: 'e.g. Insufficient Funds', type: 'text' },
      { key: 'legal_dues_context', label: 'Context of Legal Dues', placeholder: 'Brief: what was the transaction / loan about?', type: 'textarea' },
    ],
    promptTemplate: buildPrompt(
      'Legal Notice under Section 138 of the Negotiable Instruments Act, 1881',
      'Generate a statutory demand notice under Section 138 NI Act. The notice must demand payment of the cheque amount within 15 days from receipt, failing which a complaint will be filed. Include the statutory references to Section 138 and the consequences of non-payment.',
      'Use the following fields: Complainant name and address (sender), Drawer name and address (recipient), Cheque number, date, amount, drawn bank, dishonour date, reason for dishonour, and context of legal dues.'
    ),
  },
  {
    id: 'bail-bnss',
    title: 'Bail Application under BNSS',
    category: 'court',
    categoryLabel: CATEGORY_LABELS.court,
    description:
      'Bail application under the Bharatiya Nagarik Suraksha Sanhita (BNSS) for seeking regular or anticipatory bail.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'court_name', label: 'Court Name', placeholder: 'e.g. Court of the Sessions Judge, Surat', type: 'text', required: true },
      { key: 'applicant_name', label: 'Applicant / Accused Name', placeholder: 'e.g. Rajesh Kumar', type: 'text', required: true },
      { key: 'applicant_address', label: 'Applicant Address', placeholder: 'Full address', type: 'text' },
      { key: 'respondent_name', label: 'Respondent / State', placeholder: 'e.g. State of Gujarat', type: 'text', required: true },
      { key: 'fir_number', label: 'FIR / Crime Number', placeholder: 'e.g. CR No. 123/2024', type: 'text' },
      { key: 'police_station', label: 'Police Station', placeholder: 'e.g. Athwa Police Station', type: 'text' },
      { key: 'sections', label: 'Sections Invoked', placeholder: 'e.g. Sections 318, 324 of BNSS', type: 'text' },
      { key: 'custody_status', label: 'Custody Status', placeholder: 'e.g. In judicial custody since 10/04/2024 / Not arrested', type: 'text' },
      { key: 'grounds', label: 'Grounds for Bail', placeholder: 'Key facts and grounds supporting bail', type: 'textarea', required: true },
    ],
    promptTemplate: buildPrompt(
      'Bail Application under Bharatiya Nagarik Suraksha Sanhita (BNSS)',
      'Generate a formal bail application. Include the court header, applicant details, FIR/crime details, sections invoked, custody status, and grounds for grant of bail. End with a proper prayer seeking bail and a verification clause.',
      'Use: court name, applicant name and address, respondent (usually State), FIR number, police station, sections, custody status, and grounds for bail.'
    ),
  },
  {
    id: 'exemption-petition',
    title: 'Exemption / Adjournment Petition (Hazri Moof)',
    category: 'court',
    categoryLabel: CATEGORY_LABELS.court,
    description:
      'Application seeking exemption from personal appearance (Hazri Moof) or adjournment of hearing date.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'court_name', label: 'Court Name', placeholder: 'e.g. Court of the CJM, Bhavnagar', type: 'text', required: true },
      { key: 'case_number', label: 'Case Number', placeholder: 'e.g. Criminal Case No. 45/2024', type: 'text', required: true },
      { key: 'applicant_name', label: 'Applicant / Accused Name', placeholder: 'Full name', type: 'text', required: true },
      { key: 'respondent_name', label: 'Complainant / Opposite Party', placeholder: 'Full name or State', type: 'text' },
      { key: 'next_hearing_date', label: 'Next Hearing Date', placeholder: 'e.g. 25/05/2024', type: 'text', required: true },
      { key: 'reason', label: 'Reason for Exemption', placeholder: 'e.g. Medical illness / Out of station for professional work', type: 'textarea', required: true },
    ],
    promptTemplate: buildPrompt(
      'Exemption / Adjournment Petition (Hazri Moof Application)',
      'Generate an application for exemption from personal appearance on the next hearing date. State the case details, the reason for seeking exemption, and pray that the court may grant exemption and adjourn the matter.',
      'Use: court name, case number, applicant name, respondent name, next hearing date, and reason for exemption.'
    ),
  },
  {
    id: 'legal-heir-affidavit',
    title: 'Legal Heir / Succession Affidavit (Varasdari)',
    category: 'affidavit',
    categoryLabel: CATEGORY_LABELS.affidavit,
    description:
      'Affidavit declaring legal heirs and succession rights (Varasdari Dastavej) for property or claim transmission.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'deceased_name', label: 'Deceased Person Name', placeholder: 'Full name of deceased', type: 'text', required: true },
      { key: 'deceased_details', label: 'Deceased Details', placeholder: 'Age, address, date of death', type: 'text', required: true },
      { key: 'deponent_name', label: 'Deponent / Affiant Name', placeholder: 'Full name of person swearing affidavit', type: 'text', required: true },
      { key: 'deponent_relation', label: 'Relationship to Deceased', placeholder: 'e.g. Elder son / Wife', type: 'text', required: true },
      { key: 'heirs_list', label: 'List of Legal Heirs', placeholder: 'Names, ages, relationships of all legal heirs', type: 'textarea', required: true },
      { key: 'property_details', label: 'Property / Asset Details', placeholder: 'Description of property or assets in question', type: 'textarea' },
      { key: 'jurat_details', label: 'Jurat / Oath Details', placeholder: 'Place of swearing, before whom (Notary/Executive Magistrate)', type: 'text' },
    ],
    promptTemplate: buildPrompt(
      'Legal Heir / Succession Affidavit (Varasdari Dastavej)',
      'Generate a sworn affidavit of legal heirs. The affidavit must declare the death of the deceased, list all legal heirs with their relationships, and state that the deponent is one of the legal heirs. Include a proper jurat (oath clause) at the bottom with deponent signature.',
      'Use: deceased name and details, deponent name and relationship, list of all legal heirs, property details, and jurat details.'
    ),
  },
  {
    id: 'certified-copy-application',
    title: 'Urgent Certified Copy Application (Nakal Arji)',
    category: 'court',
    categoryLabel: CATEGORY_LABELS.court,
    description:
      'Application to the court registry for urgent issuance of certified copies (Nakal) of court orders or judgments.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'court_name', label: 'Court Name', placeholder: 'e.g. Court of the JMFC, Rajkot', type: 'text', required: true },
      { key: 'case_number', label: 'Case Number', placeholder: 'e.g. Criminal Case No. 78/2023', type: 'text', required: true },
      { key: 'applicant_name', label: 'Applicant Name', placeholder: 'Full name', type: 'text', required: true },
      { key: 'applicant_role', label: 'Applicant Role in Case', placeholder: 'e.g. Complainant / Accused / Advocate', type: 'text' },
      { key: 'document_type', label: 'Document Requested', placeholder: 'e.g. Judgment / Order dated 15/03/2024', type: 'text', required: true },
      { key: 'urgency_reason', label: 'Reason for Urgency', placeholder: 'e.g. Required for filing appeal within limitation period', type: 'textarea', required: true },
    ],
    promptTemplate: buildPrompt(
      'Application for Urgent Certified Copy (Nakal Arji)',
      'Generate an application to the court office/registry requesting urgent issuance of a certified copy of a specified document. State the case details, document requested, and the reason for urgency. Pray for expedited issuance.',
      'Use: court name, case number, applicant name and role, document type requested, and urgency reason.'
    ),
  },
  {
    id: 'rent-agreement',
    title: 'Residential Rent Agreement',
    category: 'property',
    categoryLabel: CATEGORY_LABELS.property,
    description:
      'Standard residential tenancy / rent agreement between landlord and tenant with terms and conditions.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'landlord_name', label: 'Landlord / Owner Name', placeholder: 'Full name', type: 'text', required: true },
      { key: 'landlord_address', label: 'Landlord Address', placeholder: 'Full address', type: 'text' },
      { key: 'tenant_name', label: 'Tenant Name', placeholder: 'Full name', type: 'text', required: true },
      { key: 'tenant_address', label: 'Tenant Current Address', placeholder: 'Full address', type: 'text' },
      { key: 'property_address', label: 'Property Address (Rented Premises)', placeholder: 'Full address of rented property', type: 'text', required: true },
      { key: 'monthly_rent', label: 'Monthly Rent (₹)', placeholder: 'e.g. 15,000', type: 'text', required: true },
      { key: 'deposit', label: 'Security Deposit (₹)', placeholder: 'e.g. 60,000', type: 'text' },
      { key: 'tenure', label: 'Tenure / Lease Period', placeholder: 'e.g. 11 months from 01/06/2024', type: 'text', required: true },
      { key: 'terms', label: 'Additional Terms (optional)', placeholder: 'Any special conditions: maintenance, utilities, etc.', type: 'textarea' },
    ],
    promptTemplate: buildPrompt(
      'Residential Rent / Tenancy Agreement',
      'Generate a complete residential rent agreement. Include parties details, property description, rent and deposit amounts, tenure, maintenance responsibilities, termination clause, and standard terms. Format as a formal deed with witness signature lines at the bottom.',
      'Use: landlord name and address, tenant name and address, property address, monthly rent, security deposit, tenure, and any additional terms.'
    ),
  },
  {
    id: 'money-recovery-notice',
    title: 'Money Recovery Legal Notice',
    category: 'notice',
    categoryLabel: CATEGORY_LABELS.notice,
    description:
      'Legal demand notice for recovery of money owed — loan, unpaid dues, or business debt.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'creditor_name', label: 'Creditor / Sender Name', placeholder: 'Full name or company', type: 'text', required: true },
      { key: 'creditor_address', label: 'Creditor Address', placeholder: 'Full address', type: 'text' },
      { key: 'debtor_name', label: 'Debtor / Recipient Name', placeholder: 'Full name or company', type: 'text', required: true },
      { key: 'debtor_address', label: 'Debtor Address', placeholder: 'Full address', type: 'text' },
      { key: 'amount', label: 'Amount Owed (₹)', placeholder: 'e.g. 5,00,000', type: 'text', required: true },
      { key: 'debt_context', label: 'Context of Debt', placeholder: 'How the debt arose: loan / sale / services', type: 'textarea', required: true },
      { key: 'prior_demands', label: 'Prior Demands / Communications', placeholder: 'Dates and methods of previous requests for payment', type: 'textarea' },
      { key: 'demand_period', label: 'Demand Period', placeholder: 'e.g. 15 days from receipt of notice', type: 'text' },
    ],
    promptTemplate: buildPrompt(
      'Legal Notice for Recovery of Money',
      'Generate a legal demand notice for money recovery. State the debt amount, how it arose, prior demands made, and demand payment within the specified period. Warn of legal action (civil suit / Summary Suit under Order 37 CPC) if payment is not made.',
      'Use: creditor name and address, debtor name and address, amount owed, context of debt, prior demands, and demand period.'
    ),
  },
  {
    id: 'muddamal-arji',
    title: 'Vehicle / Property Seizure Return Application (Muddamal Arji)',
    category: 'court',
    categoryLabel: CATEGORY_LABELS.court,
    description:
      'Application for return of seized property or vehicle (Muddamal Arji) pending or after conclusion of criminal proceedings.',
    estimatedTime: '~30 sec',
    fields: [
      { key: 'court_name', label: 'Court Name', placeholder: 'e.g. Court of the JMFC, Anand', type: 'text', required: true },
      { key: 'case_number', label: 'Case / FIR Number', placeholder: 'e.g. CR No. 56/2024', type: 'text', required: true },
      { key: 'applicant_name', label: 'Applicant / Claimant Name', placeholder: 'Full name of owner claiming property', type: 'text', required: true },
      { key: 'applicant_address', label: 'Applicant Address', placeholder: 'Full address', type: 'text' },
      { key: 'property_type', label: 'Seized Property / Vehicle Details', placeholder: 'e.g. Hero Splendor motorcycle GJ-01-AB-1234', type: 'text', required: true },
      { key: 'seizure_date', label: 'Date of Seizure', placeholder: 'e.g. 05/04/2024', type: 'text' },
      { key: 'ownership_proof', label: 'Ownership Proof / Basis', placeholder: 'e.g. RC book in my name, sale deed, etc.', type: 'textarea', required: true },
      { key: 'grounds', label: 'Grounds for Return', placeholder: 'Why the property should be returned — not required as evidence, bona fide owner, etc.', type: 'textarea', required: true },
    ],
    promptTemplate: buildPrompt(
      'Application for Return of Seized Property (Muddamal Arji)',
      'Generate an application for return of seized property/vehicle (Muddamal). State the case details, description of seized property, ownership proof, and grounds for return. Cite that the property is not required for investigation/trial. Pray for an order directing return of the property to the applicant.',
      'Use: court name, case number, applicant name and address, property/vehicle details, seizure date, ownership proof, and grounds for return.'
    ),
  },
];

export function getTemplateById(id: string): LegalTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
