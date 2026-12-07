// backend/src/extensions/announcement-bar/types.ts
export interface AnnouncementBarConfig {
  message: string;
  badgeText: string;
  ctaLabel: string;
  ctaHref: string;
  couponCode: string;
  backgroundColor: string;
  textColor: string;
  endsAt: string;
  dismissible: boolean;
}
