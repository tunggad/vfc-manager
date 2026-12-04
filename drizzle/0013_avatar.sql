ALTER TABLE `members` ADD `avatar_file` text;--> statement-breakpoint
ALTER TABLE `members` ADD `love_text` text;--> statement-breakpoint
ALTER TABLE `members` ADD `jersey` text;--> statement-breakpoint
ALTER TABLE `members` ADD `vfc_kit` text DEFAULT 'white' NOT NULL;--> statement-breakpoint
ALTER TABLE `members` ADD `card_art_file` text;--> statement-breakpoint
ALTER TABLE `members` ADD `card_art_at` integer;