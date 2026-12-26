"use client";

import { startTransition, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Link } from "@/i18n/navigation";
import { Field, FormMessage, SubmitButton } from "./fields";
import { OwnAvatar, pictureChanged } from "./OwnAvatar";
import { removeAvatar, saveProfile, type ProfileFormState } from "./profile-actions";
import { said, useProfileForm, type ProfileFormLabels } from "./profile-forms";
import { useLeaveQuestion } from "./use-leave-question";

/** Longest side the browser shrinks a chosen photo to before sending it (the server re-encodes). */
const AVATAR_UPLOAD_SIDE = 512;

/**
 * A chosen photo, made small in the browser: phone photos are far over the 1 MB a Server Action
 * accepts. Only a convenience: the server validates and re-encodes whatever arrives.
 */
async function shrinkForUpload(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, AVATAR_UPLOAD_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) throw new Error("encode");
  // Browsers that cannot encode WebP return PNG: both are accepted.
  return new File([blob], blob.type === "image/webp" ? "avatar.webp" : "avatar.png", {
    type: blob.type,
  });
}

/** Tells the header, and every copy of the picture on these pages, that they changed. */
function useAnnounce(state: ProfileFormState) {
  useEffect(() => {
    if (!state.ok) return;
    pictureChanged();
    window.dispatchEvent(new Event("reader-badge"));
  }, [state]);
}

/**
 * The reader's name and picture (owner, 2026-12-26). A chosen picture is only shown until
 * "Save changes" sends it together with the name; a refused or failed attempt keeps both as they
 * were entered; Cancel puts both back. Removing the saved picture asks first and then happens at
 * once. Without script the name can still be saved; choosing a picture needs the browser's help.
 */
export function ProfileEditor({
  locale,
  displayName,
  initial,
  hasAvatar,
  labels,
}: {
  locale: string;
  displayName: string;
  initial: string | null;
  hasAvatar: boolean;
  labels: ProfileFormLabels;
}) {
  const save = useProfileForm(saveProfile);
  const remove = useProfileForm(removeAvatar);
  const { confirm, confirmDialog } = useConfirm();
  const form = useRef<HTMLFormElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const statusId = useId();
  const hintId = useId();
  const removeId = useId();

  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [renamed, setRenamed] = useState(false);
  // Which answer to show: the last thing done, whichever of the forms it came from. A press
  // before the script was ready has its answer from the start.
  const [last, setLast] = useState<"save" | "remove" | "unreadable" | null>(
    save.state.message ? "save" : remove.state.message ? "remove" : null,
  );
  // Presses faster than the page can redraw still send one request.
  const sending = useRef(false);

  useAnnounce(save.state);
  useAnnounce(remove.state);
  // Saved: what was entered is now what the account has.
  const [seen, setSeen] = useState(save.state);
  if (seen !== save.state) {
    setSeen(save.state);
    if (save.state.ok) {
      setPicture(null);
      setRenamed(false);
    }
  }

  useEffect(() => {
    if (!save.pending) sending.current = false;
  }, [save.pending, save.state]);

  const busy = save.pending || remove.pending || preparing;
  const unsaved = renamed || picture !== null;
  const showPicture = (next: typeof picture) => {
    if (picture) URL.revokeObjectURL(picture.url);
    setPicture(next);
  };
  const reset = () => {
    form.current?.reset();
    showPicture(null);
    setRenamed(false);
    setLast(null);
  };
  useLeaveQuestion(unsaved && !save.pending, async () => {
    const go = await confirm({
      title: labels.leaveTitle,
      text: labels.leaveText,
      confirm: labels.leave,
      cancel: labels.stay,
    });
    if (go) reset();
    return go;
  });

  const choose = (file: File | undefined) => {
    // The same file can be chosen again after it was put back.
    if (picker.current) picker.current.value = "";
    if (!file || busy) return;
    setPreparing(true);
    setLast(null);
    void shrinkForUpload(file)
      .then((small) => showPicture({ file: small, url: URL.createObjectURL(small) }))
      .catch(() => setLast("unreadable"))
      .finally(() => setPreparing(false));
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    // Before the script is ready the browser posts the form itself.
    if (!save.hydrated) return save.onSubmit(event);
    event.preventDefault();
    if (busy || sending.current) return;
    setLast("save");
    if (!save.online()) return;
    sending.current = true;
    const data = new FormData(event.currentTarget);
    data.delete("avatar");
    if (picture) data.set("avatar", picture.file);
    startTransition(() => save.action(data));
  };
  const askToRemove = async () => {
    if (busy) return;
    const yes = await confirm({
      title: labels.removeTitle,
      text: labels.removeText,
      confirm: labels.avatarRemove,
      cancel: labels.keepPicture,
      danger: true,
    });
    if (!yes) return;
    setLast("remove");
    if (!remove.online()) return;
    const data = new FormData();
    data.set("locale", locale);
    startTransition(() => remove.action(data));
  };

  const answer = last === "remove" ? remove : save;
  const message =
    last === "unreadable"
      ? { message: labels.messages.avatarInvalid, connection: null }
      : last
        ? said(answer, labels)
        : picture
          ? { message: labels.pictureChosen, ok: true, connection: null }
          : { connection: null };

  return (
    <>
      {confirmDialog}
      <form
        ref={form}
        action={save.action}
        onSubmit={submit}
        className="account-form profile-editor"
        aria-describedby={statusId}
        data-testid="profile-form"
        data-ready={save.hydrated ? "" : undefined}
      >
        <input type="hidden" name="locale" value={locale} />
        <div className="profile-picture">
          <div
            data-testid={picture ? "avatar-preview" : hasAvatar ? "avatar-image" : "avatar-initial"}
          >
            {picture ? (
              <Avatar src={picture.url} initial={initial} size="large" />
            ) : (
              <OwnAvatar has={hasAvatar} initial={initial} size="large" />
            )}
          </div>
          <div className="profile-picture-actions">
            <label className="plain-button file-button">
              {hasAvatar || picture ? labels.changePicture : labels.addPicture}
              <input
                ref={picker}
                type="file"
                name="avatar"
                accept="image/jpeg,image/png,image/webp"
                disabled={!save.hydrated}
                aria-describedby={hintId}
                onChange={(event) => choose(event.currentTarget.files?.[0])}
              />
            </label>
            {picture ? (
              <button type="button" className="plain-button" onClick={() => showPicture(null)}>
                {labels.undoPicture}
              </button>
            ) : hasAvatar ? (
              <button
                type="submit"
                form={removeId}
                className="plain-button"
                aria-disabled={busy || undefined}
                onClick={(event) => {
                  if (!remove.hydrated) return;
                  event.preventDefault();
                  void askToRemove();
                }}
              >
                {remove.pending ? labels.saving : labels.remove}
              </button>
            ) : null}
          </div>
          <p id={hintId} className="field-hint">
            {labels.avatarHint}
          </p>
        </div>
        <Field
          label={labels.displayName}
          hint={labels.displayNameShown}
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={60}
          defaultValue={displayName}
          invalid={last === "save" && save.state.message === "invalidInput"}
          onInput={(event) => {
            setRenamed(event.currentTarget.value !== displayName);
            if (last === "save" && save.state.ok) setLast(null);
          }}
        />
        <FormMessage id={statusId} testId="profile-message" said={message} labels={labels} />
        <div className="form-actions">
          <SubmitButton
            pending={save.pending}
            label={labels.saveChanges}
            pendingLabel={labels.saving}
          />
          <Link href="/account" className="plain-button" data-leaves="" onClick={reset}>
            {labels.cancel}
          </Link>
        </div>
      </form>
      <form id={removeId} action={remove.action} hidden>
        <input type="hidden" name="locale" value={locale} />
      </form>
    </>
  );
}
