-- Meta co the dang nhap rieng cho DANG BAI (ung dung A2), khong chi TikTok:
-- - `SocialAccount` khong con gioi han provider = 'tiktok'.
-- - `PublishDestination` cho phep mot Meta network gan binding voi tai khoan
--   dang bai (khong chi inbox nhu truoc).
ALTER TABLE "SocialAccount" DROP CONSTRAINT "SocialAccount_tiktok_check";--> statement-breakpoint
ALTER TABLE "PublishDestination" DROP CONSTRAINT "PublishDestination_tiktok_check";--> statement-breakpoint
ALTER TABLE "PublishDestination" ADD CONSTRAINT "PublishDestination_provider_binding_check" CHECK (("provider" <> 'tiktok') OR ("socialAccountDestinationId" IS NOT NULL));
