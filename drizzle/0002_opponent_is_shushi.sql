-- The opponent in games played here used to be saved as "Maia <rating>".
UPDATE `games` SET `pgn` = replace(`pgn`, '[White "' || `white` || '"]', '[White "Shushi"]'), `white` = 'Shushi' WHERE `source` = 'stockshushi' AND `white` GLOB 'Maia [0-9]*';--> statement-breakpoint
UPDATE `games` SET `pgn` = replace(`pgn`, '[Black "' || `black` || '"]', '[Black "Shushi"]'), `black` = 'Shushi' WHERE `source` = 'stockshushi' AND `black` GLOB 'Maia [0-9]*';
