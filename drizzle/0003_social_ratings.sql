CREATE TABLE `social_ratings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ratee_id` integer NOT NULL,
	`rater_key` text NOT NULL,
	`value` integer NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`ratee_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_ratings_unique` ON `social_ratings` (`ratee_id`,`rater_key`);