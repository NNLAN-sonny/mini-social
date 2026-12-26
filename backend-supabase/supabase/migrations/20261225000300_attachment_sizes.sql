-- Expose attachment sizes for editor quota checks; authoritative quotas remain in the save API.
BEGIN;
CREATE OR REPLACE FUNCTION mini_social.revision_json(r mini_social.article_revisions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'revisionId',r.id,'revisionNumber',r.revision_number,'draftVersion',mini_social.version(r.row_version),
 'articleFormat',r.article_format,'contentDoc',r.content_doc,'contentText',r.content_text,'title',r.title,'descriptionDoc',r.description_doc,'resolutionDoc',r.resolution_doc,'richTextVersion',r.rich_text_version,
 'publishedAt',r.published_at,'publishedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.published_by_user_id),
 'updatedAt',r.updated_at,'updatedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.updated_by_user_id),
 'restoredFromRevisionNumber',(SELECT revision_number FROM mini_social.article_revisions WHERE id=r.restored_from_revision_id),
 'metadata',jsonb_build_object('productId',r.product_id,'moduleId',r.module_id,'appliedVersions',r.applied_versions,'errorCodes',r.error_codes,'alternativePhrases',r.alternative_phrases,
 'tagIds',coalesce((SELECT jsonb_agg(tag_id) FROM mini_social.revision_tags WHERE revision_id=r.id),'[]')),
 'attachmentRefs',coalesce((SELECT jsonb_agg(jsonb_build_object('attachmentId',ref.attachment_id,'section',ref.section,'position',ref.position,'caption',ref.caption,'name',f.original_name,'mime',f.detected_mime,'byteSize',f.byte_size) ORDER BY ref.section,ref.position)
 FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id WHERE ref.revision_id=r.id),'[]'));
$$;


COMMIT;
