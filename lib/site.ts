export const siteTitle = 'Events in Linz and across Austria | Iventz'
export const operator = {
  name: 'Andrei Eroshenkov',
  location: 'Linz, Austria',
  email: 'anordgame@gmail.com',
}
export const updated = '23 December 2026'
export const policyLinks = [
  ['terms', 'Terms of Use'],
  ['privacy', 'Privacy Policy'],
  ['cookies', 'Cookie Policy'],
  ['guidelines', 'Community Guidelines'],
  ['accessibility', 'Accessibility'],
  ['imprint', 'Impressum'],
  ['contact', 'Contact & reports'],
] as const

export type PageName = (typeof policyLinks)[number][0]
