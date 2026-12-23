CREATE OR REPLACE FUNCTION mini_social.rank(query text, fields text[], errors text[], phrases text[], product uuid)
RETURNS integer LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
 variants text[]:=ARRAY[query]; variant text; words text[]; tokens text[];
 score integer:=0; i integer; a record; w text;
 level integer; field_level integer; word_index integer;
BEGIN
 FOR a IN SELECT * FROM (
  SELECT DISTINCT ON (mini_social.search_text(source_phrase)) source_phrase,expansion_phrase,product_id
  FROM mini_social.search_aliases WHERE is_active AND (product_id IS NULL OR product_id=product) AND query !~ '[0-9]'
  ORDER BY mini_social.search_text(source_phrase),product_id NULLS LAST
 ) scoped ORDER BY length(source_phrase) DESC,source_phrase LOOP
  IF cardinality(variants)>=6 THEN EXIT; END IF;
  IF strpos(' '||query||' ',' '||mini_social.search_text(a.source_phrase)||' ')>0 THEN
   variants:=array_append(variants,trim(replace(' '||query||' ',' '||mini_social.search_text(a.source_phrase)||' ',' '||mini_social.search_text(a.expansion_phrase)||' ')));
  END IF;
 END LOOP;
 FOREACH variant IN ARRAY variants LOOP
  words:=mini_social.tokens(variant);
  IF cardinality(words)=0 THEN CONTINUE; END IF;
  FOR i IN 1..cardinality(fields) LOOP
   tokens:=coalesce(mini_social.tokens(mini_social.search_text(coalesce(fields[i],''))),'{}');
   field_level:=3;
   FOR word_index IN 1..cardinality(words) LOOP
    w:=words[word_index];
    IF w=ANY(tokens) THEN level:=3;
    ELSIF word_index=cardinality(words) AND length(w)>=2 AND EXISTS(
     SELECT 1 FROM unnest(tokens) t WHERE left(t,length(w))=w
    ) THEN level:=2;
    ELSIF length(w)>=4 AND w ~ '^[[:alpha:]]+$' AND EXISTS(
     SELECT 1 FROM unnest(tokens) t WHERE t ~ '^[[:alpha:]]+$' AND mini_social.one_edit(w,t)
    ) THEN level:=1;
    ELSE level:=0;
    END IF;
    field_level:=least(field_level,level);
   END LOOP;
   IF field_level>0 THEN score:=greatest(score,field_level*10+1-i); END IF;
  END LOOP;
  IF EXISTS(SELECT 1 FROM unnest(errors) e WHERE mini_social.search_text(e)=variant)
   OR EXISTS(SELECT 1 FROM unnest(phrases) p WHERE strpos(' '||mini_social.search_text(p)||' ',' '||variant||' ')>0)
  THEN score:=greatest(score,27); END IF;
 END LOOP;
 RETURN score;
END; $$;
