ALTER TABLE `registrations` ADD `removed_reason` text;--> statement-breakpoint
ALTER TABLE `registrations` ADD `removed_by` integer REFERENCES members(id);--> statement-breakpoint
ALTER TABLE `registrations` ADD `removed_at` integer;