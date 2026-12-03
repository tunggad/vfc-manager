PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_skill_ratings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ratee_id` integer NOT NULL,
	`rater_key` text NOT NULL,
	`attr_set` text NOT NULL,
	`skill` real,
	`speed` real,
	`physical` real,
	`stamina` real,
	`def_aware` real,
	`off_aware` real,
	`gk_skill` real,
	`foot_skill` real,
	`def_mgmt` real,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`ratee_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_skill_ratings`("id", "ratee_id", "rater_key", "attr_set", "skill", "speed", "physical", "stamina", "def_aware", "off_aware", "gk_skill", "foot_skill", "def_mgmt", "updated_at") SELECT "id", "ratee_id", "rater_key", "attr_set", "skill", "speed", "physical", "stamina", "def_aware", "off_aware", "gk_skill", "foot_skill", "def_mgmt", "updated_at" FROM `skill_ratings`;--> statement-breakpoint
DROP TABLE `skill_ratings`;--> statement-breakpoint
ALTER TABLE `__new_skill_ratings` RENAME TO `skill_ratings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `skill_ratings_unique` ON `skill_ratings` (`ratee_id`,`rater_key`,`attr_set`);--> statement-breakpoint
UPDATE `skill_ratings` SET `skill` = NULL, `speed` = NULL, `physical` = NULL, `stamina` = NULL, `def_aware` = NULL, `off_aware` = NULL WHERE `attr_set` = 'GK';
