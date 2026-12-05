-- VFC kit is no longer chosen by the member: give everyone still on the default a random one.
-- Members with a loved team or an AI portrait keep theirs, so no drawn card changes.
UPDATE `members` SET `vfc_kit` = 'red' WHERE `vfc_kit` = 'white' AND `jersey` IS NULL AND `card_art_file` IS NULL AND abs(random()) % 2 = 0;
