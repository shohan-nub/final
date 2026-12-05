CREATE TABLE `admin_sessions` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`token_hash` char(64) NOT NULL,
	`csrf_hash` char(64) NOT NULL,
	`user_agent_hash` char(64),
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `admin_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_sessions_token_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `admin_users` (
	`id` char(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`role` enum('owner','editor') NOT NULL DEFAULT 'editor',
	`is_active` boolean NOT NULL DEFAULT true,
	`failed_login_count` smallint unsigned NOT NULL DEFAULT 0,
	`locked_until` datetime(3),
	`last_login_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `admin_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` char(36) NOT NULL,
	`actor_id` char(36),
	`action` varchar(80) NOT NULL,
	`entity_type` varchar(64) NOT NULL,
	`entity_id` varchar(80),
	`details` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contact_inquiries` (
	`id` char(36) NOT NULL,
	`kind` enum('project-inquiry','general') NOT NULL,
	`name` varchar(100) NOT NULL,
	`email` varchar(254) NOT NULL,
	`company` varchar(150),
	`subject` varchar(160) NOT NULL,
	`service_key` varchar(64),
	`service_label` varchar(160) NOT NULL,
	`budget_key` varchar(32),
	`budget_label` varchar(80),
	`timeline` varchar(150),
	`website_url` varchar(2048),
	`message` text NOT NULL,
	`status` enum('new','emailed','delivery_failed','archived') NOT NULL DEFAULT 'new',
	`email_provider` varchar(16),
	`email_provider_id` varchar(255),
	`attempt_count` smallint unsigned NOT NULL DEFAULT 0,
	`last_error_code` varchar(64),
	`sent_at` datetime(3),
	`idempotency_key` char(36),
	`request_hash` char(64),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `contact_inquiries_id` PRIMARY KEY(`id`),
	CONSTRAINT `contact_inquiries_idempotency_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` char(36) NOT NULL,
	`kind` enum('image','video') NOT NULL,
	`source_kind` enum('local','uploaded') NOT NULL DEFAULT 'uploaded',
	`storage_key` varchar(512) NOT NULL,
	`public_path` varchar(1024),
	`mime_type` varchar(100) NOT NULL,
	`byte_size` bigint unsigned NOT NULL,
	`sha256` char(64) NOT NULL,
	`width` int unsigned,
	`height` int unsigned,
	`duration_ms` int unsigned,
	`alt_text` varchar(300),
	`visibility` enum('private','public') NOT NULL DEFAULT 'private',
	`status` enum('pending','ready','quarantined','deleted') NOT NULL DEFAULT 'pending',
	`version` int unsigned NOT NULL DEFAULT 1,
	`uploaded_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `media_assets_id` PRIMARY KEY(`id`),
	CONSTRAINT `media_assets_storage_key_unique` UNIQUE(`storage_key`)
);
--> statement-breakpoint
CREATE TABLE `project_media` (
	`id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`media_asset_id` char(36) NOT NULL,
	`alt_text` varchar(300),
	`caption` varchar(1000),
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `project_media_id` PRIMARY KEY(`id`),
	CONSTRAINT `project_media_pair_unique` UNIQUE(`project_id`,`media_asset_id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` char(36) NOT NULL,
	`public_key` varchar(64) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`title` varchar(160) NOT NULL,
	`description` text,
	`display_label` varchar(160),
	`cover_media_id` char(36),
	`cover_alt` varchar(300) NOT NULL,
	`live_url` varchar(2048),
	`github_url` varchar(2048),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_published` boolean NOT NULL DEFAULT false,
	`published_at` datetime(3),
	`version` int unsigned NOT NULL DEFAULT 1,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `projects_id` PRIMARY KEY(`id`),
	CONSTRAINT `projects_public_key_unique` UNIQUE(`public_key`),
	CONSTRAINT `projects_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `projects_public_cover_check` CHECK(`projects`.`is_published` = 0 OR (`projects`.`cover_media_id` IS NOT NULL AND `projects`.`published_at` IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE `site_media_slots` (
	`slot_key` varchar(80) NOT NULL,
	`media_asset_id` char(36) NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`version` int unsigned NOT NULL DEFAULT 1,
	`updated_by` char(36),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `site_media_slots_slot_key` PRIMARY KEY(`slot_key`)
);
--> statement-breakpoint
ALTER TABLE `admin_sessions` ADD CONSTRAINT `admin_sessions_user_id_admin_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_id_admin_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `admin_users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `media_assets` ADD CONSTRAINT `media_assets_uploaded_by_admin_users_id_fk` FOREIGN KEY (`uploaded_by`) REFERENCES `admin_users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `project_media` ADD CONSTRAINT `project_media_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `project_media` ADD CONSTRAINT `project_media_media_asset_id_media_assets_id_fk` FOREIGN KEY (`media_asset_id`) REFERENCES `media_assets`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `projects` ADD CONSTRAINT `projects_cover_media_id_media_assets_id_fk` FOREIGN KEY (`cover_media_id`) REFERENCES `media_assets`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `site_media_slots` ADD CONSTRAINT `site_media_slots_media_asset_id_media_assets_id_fk` FOREIGN KEY (`media_asset_id`) REFERENCES `media_assets`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `site_media_slots` ADD CONSTRAINT `site_media_slots_updated_by_admin_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `admin_users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `admin_sessions_user_idx` ON `admin_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `admin_sessions_expiry_idx` ON `admin_sessions` (`expires_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_created_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_entity_idx` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `contact_inquiries_created_idx` ON `contact_inquiries` (`created_at`);--> statement-breakpoint
CREATE INDEX `contact_inquiries_status_idx` ON `contact_inquiries` (`status`);--> statement-breakpoint
CREATE INDEX `media_assets_public_idx` ON `media_assets` (`visibility`,`status`);--> statement-breakpoint
CREATE INDEX `project_media_order_idx` ON `project_media` (`project_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `projects_public_order_idx` ON `projects` (`is_published`,`sort_order`,`id`);