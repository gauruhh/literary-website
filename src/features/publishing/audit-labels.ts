/** Readable names for audit-log actions (written by database triggers, migrations 3–9). */
export const AUDIT_LABELS: Record<string, string> = {
  "work.created": "Work created",
  "work.status": "Work published or unpublished",
  "work.republished": "Work republished (new version)",
  "work.deleted": "Work moved to Trash",
  "work.restored": "Work restored from Trash",
  "work.purged": "Work deleted permanently",
  "section.created": "Chapter created",
  "section.status": "Chapter published or unpublished",
  "section.republished": "Chapter republished (new version)",
  "section.deleted": "Chapter moved to Trash",
  "section.restored": "Chapter restored from Trash",
  "section.purged": "Chapter deleted permanently",
  "collection.created": "Collection created",
  "collection.status": "Collection published or unpublished",
  "collection.deleted": "Collection deleted",
  "collection.item_added": "Work added to a collection",
  "collection.item_removed": "Work removed from a collection",
  "comment.moderated": "Comment moderated",
};

export const auditLabel = (action: string) => AUDIT_LABELS[action] ?? action;
