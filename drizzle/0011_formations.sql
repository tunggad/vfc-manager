ALTER TABLE `teams` ADD `formation` text;--> statement-breakpoint
ALTER TABLE `teams` ADD `formation_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `teams` ADD `formation_by` integer REFERENCES members(id);--> statement-breakpoint
ALTER TABLE `teams` ADD `formation_at` integer;--> statement-breakpoint
ALTER TABLE `teams` ADD `share_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `teams_share_id_unique` ON `teams` (`share_id`);