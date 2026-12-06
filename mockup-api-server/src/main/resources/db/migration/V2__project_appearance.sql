-- Folder color and icon of a project in the console. Both optional: without them the app
-- derives the color from the name and shows the default folder icon.
ALTER TABLE projects ADD COLUMN color VARCHAR(20);
ALTER TABLE projects ADD COLUMN icon VARCHAR(40);
