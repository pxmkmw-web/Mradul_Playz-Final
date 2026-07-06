/**
 * Processes a message template, replacing all {variable} placeholders.
 * Supported: {user.mention}, {user}, {level}, {server}, {membercount}
 */
function processTemplate(template, vars = {}) {
  return Object.entries(vars).reduce((str, [key, val]) => {
    return str.replaceAll(`{${key}}`, val);
  }, template);
}

module.exports = { processTemplate };
