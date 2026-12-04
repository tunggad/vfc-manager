CREATE TABLE `team_extras` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`team_id` integer NOT NULL,
	`member_id` integer NOT NULL,
	`added_by` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`added_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_extras_unique` ON `team_extras` (`team_id`,`member_id`);--> statement-breakpoint
ALTER TABLE `team_players` ADD `absent` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `teams` ADD `attendance_by` integer REFERENCES members(id);--> statement-breakpoint
ALTER TABLE `teams` ADD `attendance_at` integer;