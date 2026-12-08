/**
 * The vendor agreement wording, in one place. The PDF and the admin preview
 * both use this, so they always say the same thing.
 * Matches how FLA works now: free listing, buyers contact vendors on WhatsApp,
 * vendors pay per buyer click, FLA does not handle payments.
 */
import { WHATSAPP_CLICK_PRICE_GHS } from '../common/whatsapp-clicks.util';

export type AgreementRow = [label: string, value: string];
export type AgreementTerm = [title: string, body: string];

const clickPrice = `GHS ${WHATSAPP_CLICK_PRICE_GHS.toFixed(2)}`;

export function agreementCommercialRows(vendor: any): AgreementRow[] {
  const since = vendor?.subscriptionStartsAt || vendor?.createdAt;
  return [
    ['Listing on FLA', 'Free'],
    ['Buyer contact fee', `${clickPrice} per WhatsApp click from a buyer`],
    ['How clicks are counted', 'Once per buyer number per vendor each calendar month (Ghana time). Repeat contact from the same buyer that month is free.'],
    ['Click balance', 'Prepaid. Unused clicks do not expire.'],
    ['Vendor since', since ? new Date(since).toLocaleDateString('en-GB') : '—'],
  ];
}

export const AGREEMENT_KEY_TERMS: AgreementTerm[] = [
  [
    'Marketplace & storefront.',
    'Once FLA approves the Vendor’s identity documents, the Vendor may list products on the FLA marketplace and on a dedicated storefront link, free of charge, for as long as the account remains active.',
  ],
  [
    'Onboarding & KYC.',
    'The Vendor must upload valid identification and supporting business documents after first login. Listing is unlocked only after FLA admin approval.',
  ],
  [
    'How buyers reach the Vendor.',
    'Buyers contact the Vendor directly on WhatsApp through the "Buy now" button. FLA does not take, hold or process payments. Price, payment and delivery are agreed directly between the Vendor and the buyer. FLA encourages buyers to meet the Vendor in person to buy.',
  ],
  [
    'WhatsApp clicks.',
    `The Vendor buys a prepaid balance of clicks at ${clickPrice} each. Each new buyer number that contacts the Vendor uses one click, counted once per buyer per calendar month. When the balance reaches zero, the WhatsApp button is paused until the Vendor recharges.`,
  ],
  [
    'Honest listings.',
    'The Vendor must keep product names, photos, prices, stock and location true and up to date. The Vendor may hide a price ("Ask for price") but must not mislead buyers. The Vendor must not list items they are not allowed to sell.',
  ],
  [
    'Buyer information.',
    'Buyer phone numbers received through FLA may be used only to respond to that buyer about their enquiry. The Vendor must not share them or send unwanted messages.',
  ],
  [
    'Community.',
    'Posts and comments in the FLA Community must be lawful, respectful and honest. FLA may remove any post or comment it considers inappropriate.',
  ],
  [
    'Suspension.',
    'FLA may pause listings or suspend an account that breaks this Agreement or FLA policies.',
  ],
  [
    'Credentials.',
    'The Vendor will change the temporary password provided at onboarding and keep account access secure.',
  ],
];
