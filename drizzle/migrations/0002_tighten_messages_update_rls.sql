DROP POLICY IF EXISTS msg_update_read ON public.messages;

CREATE POLICY msg_update_read
  ON public.messages
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.can_chat()
      AND EXISTS (
        SELECT 1
        FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND c.user_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.can_chat()
      AND EXISTS (
        SELECT 1
        FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND c.user_id = auth.uid()
      )
    )
  );

CREATE OR REPLACE FUNCTION public.guard_message_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
    OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
    OR NEW.sender_type IS DISTINCT FROM OLD.sender_type
    OR NEW.content IS DISTINCT FROM OLD.content
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Apenas o status de leitura da mensagem pode ser atualizado.';
  END IF;

  IF NOT public.is_admin() AND OLD.sender_type = 'cliente' THEN
    RAISE EXCEPTION 'Clientes só podem marcar respostas recebidas como lidas.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_message_update ON public.messages;

CREATE TRIGGER trg_guard_message_update
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_message_update();