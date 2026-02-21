CREATE TABLE `team_mail_delivery` (
	`mail_message_id` text NOT NULL,
	`recipient_session_id` text NOT NULL,
	`delivered_message_id` text,
	`delivered_at` integer,
	`time_created` integer NOT NULL,
	`time_updated` integer NOT NULL,
	CONSTRAINT `team_mail_delivery_pk` PRIMARY KEY(`mail_message_id`, `recipient_session_id`),
	CONSTRAINT `fk_team_mail_delivery_mail_message_id_message_id_fk` FOREIGN KEY (`mail_message_id`) REFERENCES `message`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_team_mail_delivery_recipient_session_id_session_id_fk` FOREIGN KEY (`recipient_session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_team_mail_delivery_delivered_message_id_message_id_fk` FOREIGN KEY (`delivered_message_id`) REFERENCES `message`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `team_member` (
	`team_id` text NOT NULL,
	`session_id` text NOT NULL,
	`role` text NOT NULL,
	`agent` text,
	`time_created` integer NOT NULL,
	`time_updated` integer NOT NULL,
	CONSTRAINT `team_member_pk` PRIMARY KEY(`team_id`, `session_id`),
	CONSTRAINT `fk_team_member_team_id_team_id_fk` FOREIGN KEY (`team_id`) REFERENCES `team`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_team_member_session_id_session_id_fk` FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `team` (
	`id` text PRIMARY KEY,
	`project_id` text NOT NULL,
	`hub_session_id` text NOT NULL,
	`name` text,
	`time_created` integer NOT NULL,
	`time_updated` integer NOT NULL,
	CONSTRAINT `fk_team_project_id_project_id_fk` FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_team_hub_session_id_session_id_fk` FOREIGN KEY (`hub_session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `team_task_meta` (
	`task_session_id` text PRIMARY KEY,
	`team_id` text NOT NULL,
	`status` text NOT NULL,
	`priority` text NOT NULL,
	`position` integer NOT NULL,
	`claim_session_id` text,
	`claim_expires_at` integer,
	`claim_updated_at` integer,
	`time_created` integer NOT NULL,
	`time_updated` integer NOT NULL,
	CONSTRAINT `fk_team_task_meta_task_session_id_session_id_fk` FOREIGN KEY (`task_session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_team_task_meta_team_id_team_id_fk` FOREIGN KEY (`team_id`) REFERENCES `team`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_team_task_meta_claim_session_id_session_id_fk` FOREIGN KEY (`claim_session_id`) REFERENCES `session`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
ALTER TABLE `session` ADD `team_id` text;--> statement-breakpoint
CREATE INDEX `team_mail_delivery_recipient_idx` ON `team_mail_delivery` (`recipient_session_id`);--> statement-breakpoint
CREATE INDEX `team_member_team_idx` ON `team_member` (`team_id`);--> statement-breakpoint
CREATE INDEX `team_member_session_idx` ON `team_member` (`session_id`);--> statement-breakpoint
CREATE INDEX `team_project_idx` ON `team` (`project_id`);--> statement-breakpoint
CREATE INDEX `team_hub_session_idx` ON `team` (`hub_session_id`);--> statement-breakpoint
CREATE INDEX `team_task_meta_team_idx` ON `team_task_meta` (`team_id`);--> statement-breakpoint
CREATE INDEX `team_task_meta_claim_idx` ON `team_task_meta` (`claim_session_id`);