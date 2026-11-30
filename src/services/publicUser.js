'use strict';

const { AVATAR_ICONS, AVATAR_COLORS } = require('../constants');

// What the outside world may know about a user row: never the password hash, only whether one exists.
// An avatar counts only when both stored keys are still on the lists.
function publicUser(u) {
  const hasAvatar = AVATAR_ICONS.includes(u.avatar_icon) && AVATAR_COLORS.includes(u.avatar_color);
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    avatar: hasAvatar ? { icon: u.avatar_icon, color: u.avatar_color } : null,
    hasPassword: Boolean(u.password_hash),
  };
}

module.exports = { publicUser };
