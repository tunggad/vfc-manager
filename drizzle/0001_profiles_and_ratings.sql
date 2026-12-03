CREATE TABLE `skill_ratings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ratee_id` integer NOT NULL,
	`rater_key` text NOT NULL,
	`attr_set` text NOT NULL,
	`skill` real NOT NULL,
	`speed` real NOT NULL,
	`physical` real NOT NULL,
	`stamina` real NOT NULL,
	`def_aware` real NOT NULL,
	`off_aware` real NOT NULL,
	`gk_skill` real,
	`foot_skill` real,
	`def_mgmt` real,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`ratee_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `skill_ratings_unique` ON `skill_ratings` (`ratee_id`,`rater_key`,`attr_set`);--> statement-breakpoint
ALTER TABLE `members` ADD `shirt_number` integer;--> statement-breakpoint
ALTER TABLE `members` ADD `height_cm` integer;--> statement-breakpoint
ALTER TABLE `members` ADD `weight_kg` integer;--> statement-breakpoint
ALTER TABLE `members` ADD `position1` text;--> statement-breakpoint
ALTER TABLE `members` ADD `position2` text;