export const SHOWROOM_CONTACT_EMAIL = 'hello@node01.design'

export const SITE_METADATA: Record<
  'en' | 'zh',
  { title: string; description: string; ogLocale: string }
> = {
  en: {
    title: 'NODE/01 | Personal Digital Showroom',
    description:
      'NODE/01 is a personal digital showroom for realtime graphics, interaction design, and emerging media experiments.',
    ogLocale: 'en_US',
  },
  zh: {
    title: 'NODE/01 | 个人数字展厅',
    description:
      'NODE/01 个人数字展厅，一个以实时图形、交互设计和新媒体实验构成的数字观测站。',
    ogLocale: 'zh_CN',
  },
}
