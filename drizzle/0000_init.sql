CREATE TABLE `activity` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`day` text NOT NULL,
	`kind` text NOT NULL,
	`xp` integer NOT NULL,
	`correct` integer,
	`ref` text,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `activity_day` ON `activity` (`day`);--> statement-breakpoint
CREATE TABLE `custom_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course` text NOT NULL,
	`name` text NOT NULL,
	`moves` text NOT NULL,
	`source` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `games` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`url` text,
	`pgn` text NOT NULL,
	`white` text NOT NULL,
	`black` text NOT NULL,
	`white_elo` integer,
	`black_elo` integer,
	`my_color` text NOT NULL,
	`result` text NOT NULL,
	`speed` text,
	`eco` text,
	`opening` text,
	`played_at` integer NOT NULL,
	`reviewed_at` integer,
	`review` text
);
--> statement-breakpoint
CREATE INDEX `games_played` ON `games` (`played_at`);--> statement-breakpoint
CREATE TABLE `mistakes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`game_id` text NOT NULL,
	`ply` integer NOT NULL,
	`fen` text NOT NULL,
	`played_uci` text NOT NULL,
	`best_uci` text NOT NULL,
	`accept` text NOT NULL,
	`kind` text NOT NULL,
	`phase` text NOT NULL,
	`win_loss` real NOT NULL,
	`explanation` text,
	`due` integer NOT NULL,
	`stability` real DEFAULT 0 NOT NULL,
	`difficulty` real DEFAULT 0 NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`state` integer DEFAULT 0 NOT NULL,
	`card` text,
	`last_review` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mistake_uq` ON `mistakes` (`game_id`,`ply`);--> statement-breakpoint
CREATE INDEX `mistake_due` ON `mistakes` (`due`);--> statement-breakpoint
CREATE TABLE `opening_cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course` text NOT NULL,
	`unit` text NOT NULL,
	`epd` text NOT NULL,
	`moves` text NOT NULL,
	`path` text NOT NULL,
	`due` integer NOT NULL,
	`stability` real DEFAULT 0 NOT NULL,
	`difficulty` real DEFAULT 0 NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`state` integer DEFAULT 0 NOT NULL,
	`card` text,
	`last_review` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `opening_card_uq` ON `opening_cards` (`course`,`epd`);--> statement-breakpoint
CREATE INDEX `opening_card_due` ON `opening_cards` (`due`);--> statement-breakpoint
CREATE TABLE `puzzle_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`puzzle_id` text NOT NULL,
	`puzzle_rating` integer NOT NULL,
	`themes` text NOT NULL,
	`correct` integer NOT NULL,
	`used_hint` integer DEFAULT false NOT NULL,
	`ms` integer NOT NULL,
	`rating_after` integer NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `attempt_at` ON `puzzle_attempts` (`at`);--> statement-breakpoint
CREATE INDEX `attempt_puzzle` ON `puzzle_attempts` (`puzzle_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `unit_progress` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course` text NOT NULL,
	`unit` text NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL,
	`runs` integer DEFAULT 0 NOT NULL,
	`best_accuracy` real DEFAULT 0 NOT NULL,
	`completed_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unit_progress_uq` ON `unit_progress` (`course`,`unit`);