-- A person's avatar: an icon and a colour, both chosen from fixed lists by the service. Empty means "show initials".
ALTER TABLE users ADD COLUMN avatar_icon TEXT;
ALTER TABLE users ADD COLUMN avatar_color TEXT;
