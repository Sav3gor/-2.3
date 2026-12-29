const legacyConflict = 'Статус змінився в іншій вкладці.';

export function isStatusConflict(edit) {
  if (edit.issueStatus === undefined) {
    // Earlier TaskFlow builds also included the HTTP code in the message.
    return edit.issue === legacyConflict || edit.issue === '409 · ' + legacyConflict;
  }
  return edit.issueStatus === 409;
}
