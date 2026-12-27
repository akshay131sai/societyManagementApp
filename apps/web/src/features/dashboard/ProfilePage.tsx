import { Camera, ImagePlus, Mail, Pencil, Plus, Shield, Trash2, X } from "lucide-react";
import * as React from "react";

import {
  NFAvatar,
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFField,
  NFInput,
  NFPageHeader,
  NFStatusBadge,
  NFTextarea,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store";
import { patchPrincipal } from "@/store/authSlice";

const SUGGESTED_INTERESTS = [
  "Cooking",
  "Cricket",
  "Reading",
  "Yoga",
  "Music",
  "Gardening",
  "Photography",
  "Travel",
  "Cycling",
  "Chess",
  "Badminton",
  "Fitness",
];

interface ProfileResponse {
  id: string;
  email: string;
  display_name: string;
  phone: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  interests: string[];
}

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const principal = useAppSelector((s) => s.auth.principal);
  const society = useAppSelector((s) => s.auth.society);

  const avatarInputRef = React.useRef<HTMLInputElement | null>(null);
  const bannerInputRef = React.useRef<HTMLInputElement | null>(null);

  const [editing, setEditing] = React.useState(false);
  const [displayName, setDisplayName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [bio, setBio] = React.useState("");
  const [interests, setInterests] = React.useState<string[]>([]);
  const [interestDraft, setInterestDraft] = React.useState("");

  const [saving, setSaving] = React.useState(false);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [uploadingBanner, setUploadingBanner] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!principal) return;
    setDisplayName(principal.display_name ?? "");
    setPhone(principal.phone ?? "");
    setBio(principal.bio ?? "");
    setInterests(principal.interests ?? []);
  }, [principal, editing]);

  if (!principal) return null;

  async function handleUploadImage(kind: "avatar" | "banner", file: File | undefined) {
    if (!file) return;
    setError(null);
    setNotice(null);
    const setBusy = kind === "avatar" ? setUploadingAvatar : setUploadingBanner;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (kind === "avatar") {
        const res = await api.post<{ avatar_url: string | null }>("/auth/profile/avatar", form);
        dispatch(patchPrincipal({ avatar_url: res.avatar_url }));
        setNotice("Profile picture updated.");
      } else {
        const res = await api.post<{ banner_url: string | null }>("/auth/profile/banner", form);
        dispatch(patchPrincipal({ banner_url: res.banner_url }));
        setNotice("Banner image updated.");
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Could not upload ${kind}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveImage(kind: "avatar" | "banner") {
    setError(null);
    setNotice(null);
    const setBusy = kind === "avatar" ? setUploadingAvatar : setUploadingBanner;
    setBusy(true);
    try {
      if (kind === "avatar") {
        await api.delete("/auth/profile/avatar");
        dispatch(patchPrincipal({ avatar_url: null }));
        setNotice("Profile picture removed.");
      } else {
        await api.delete("/auth/profile/banner");
        dispatch(patchPrincipal({ banner_url: null }));
        setNotice("Banner image removed.");
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Could not remove ${kind}.`);
    } finally {
      setBusy(false);
    }
  }

  function addInterest(raw?: string) {
    const label = (raw ?? interestDraft).trim().slice(0, 40);
    if (!label) return;
    if (interests.some((i) => i.toLowerCase() === label.toLowerCase())) {
      setInterestDraft("");
      return;
    }
    if (interests.length >= 20) {
      setError("You can add up to 20 interests.");
      return;
    }
    setInterests((prev) => [...prev, label]);
    setInterestDraft("");
  }

  function removeInterest(item: string) {
    setInterests((prev) => prev.filter((i) => i !== item));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.patch<ProfileResponse>("/auth/profile", {
        display_name: displayName.trim(),
        phone: phone.trim(),
        bio: bio.trim(),
        interests,
      });
      dispatch(
        patchPrincipal({
          display_name: updated.display_name,
          phone: updated.phone,
          bio: updated.bio,
          interests: updated.interests,
          avatar_url: updated.avatar_url,
          banner_url: updated.banner_url,
        }),
      );
      setEditing(false);
      setNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  const savedInterests = principal.interests ?? [];

  return (
    <>
      <NFPageHeader
        title="Profile"
        description="Introduce yourself to your neighbors with a photo, banner, bio, and interests."
        actions={
          !editing ? (
            <NFButton onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Edit profile
            </NFButton>
          ) : undefined
        }
      />

      {error && (
        <div
          role="alert"
          className="mb-4 max-w-4xl rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-4 py-2.5 text-sm text-[var(--nf-danger)]"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 max-w-4xl rounded-[var(--nf-radius-sm)] border border-[var(--nf-success)]/30 bg-[var(--nf-success-subtle)] px-4 py-2.5 text-sm text-[var(--nf-success)]">
          {notice}
        </div>
      )}

      {/* Hidden file inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleUploadImage("avatar", e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleUploadImage("banner", e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="max-w-4xl space-y-5">
        {/* Banner + Avatar Hero Card */}
        <NFCard className="overflow-hidden">
          <div className="group relative h-44 w-full bg-gradient-to-r from-[var(--nf-primary)]/85 via-[var(--nf-primary)]/60 to-[var(--nf-info)]/70 sm:h-52">
            {principal.banner_url && (
              <img
                src={principal.banner_url}
                alt="Profile banner"
                className="h-full w-full object-cover"
              />
            )}
            <div className="absolute right-3 top-3 flex items-center gap-2">
              <NFButton
                type="button"
                variant="secondary"
                size="sm"
                loading={uploadingBanner}
                onClick={() => bannerInputRef.current?.click()}
                className="bg-white/90 text-[var(--nf-text)] shadow-sm backdrop-blur-sm hover:bg-white"
              >
                <ImagePlus className="size-4" />
                {principal.banner_url ? "Change banner" : "Add banner"}
              </NFButton>
              {principal.banner_url && (
                <NFButton
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  aria-label="Remove banner"
                  onClick={() => void handleRemoveImage("banner")}
                  className="bg-white/90 text-[var(--nf-danger)] shadow-sm backdrop-blur-sm hover:bg-white"
                >
                  <Trash2 className="size-4" />
                </NFButton>
              )}
            </div>
          </div>

          <NFCardBody className="relative pt-0">
            <div className="-mt-12 flex flex-wrap items-end justify-between gap-4 pb-2">
              <div className="flex flex-wrap items-end gap-4">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="group relative rounded-full ring-4 ring-[var(--nf-surface)] focus:outline-none focus:ring-[var(--nf-primary)]"
                    title="Click to change profile picture"
                    aria-label="Change profile picture"
                  >
                    <NFAvatar
                      key={principal.avatar_url ?? "default"}
                      name={principal.display_name}
                      src={principal.avatar_url}
                      size={92}
                    />
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <Camera className="size-6" />
                    </span>
                  </button>
                  {principal.avatar_url && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveImage("avatar")}
                      title="Remove profile picture"
                      aria-label="Remove profile picture"
                      className="absolute -right-1 bottom-0 flex size-7 items-center justify-center rounded-full border border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-danger)] shadow-sm hover:bg-[var(--nf-danger-subtle)]"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="pb-1">
                  <h2 className="text-xl font-semibold text-[var(--nf-text)]">
                    {principal.display_name}
                  </h2>
                  <p className="text-sm text-[var(--nf-text-muted)]">{principal.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {principal.roles.map((role) => (
                      <NFStatusBadge key={role} status={role} tone="primary" />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pb-1">
                <NFButton
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  <Camera className="size-4" />
                  {principal.avatar_url ? "Change photo" : "Add photo"}
                </NFButton>
              </div>
            </div>
          </NFCardBody>
        </NFCard>

        {/* Edit Form OR About + Interests Display */}
        {editing ? (
          <NFCard>
            <NFCardHeader
              title="Edit profile"
              description="Help neighbors get to know you."
            />
            <NFCardBody>
              <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <NFField label="Display name" htmlFor="prof-name" required>
                    <NFInput
                      id="prof-name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </NFField>
                  <NFField label="Mobile number" htmlFor="prof-phone" hint="10-digit Indian number">
                    <NFInput
                      id="prof-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      maxLength={15}
                    />
                  </NFField>
                </div>

                <NFField
                  label="Bio / About you"
                  htmlFor="prof-bio"
                  hint="Introduce yourself to other neighbors."
                >
                  <NFTextarea
                    id="prof-bio"
                    rows={4}
                    maxLength={1000}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Hi neighbors! I live in Tower A and love weekend cycling and gardening…"
                  />
                </NFField>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[var(--nf-text)]">
                    Interests &amp; hobbies ({interests.length}/20)
                  </label>
                  <div className="flex gap-2">
                    <NFInput
                      value={interestDraft}
                      onChange={(e) => setInterestDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addInterest();
                        }
                      }}
                      placeholder="Add a hobby (e.g. Cricket, Cooking, Yoga)"
                    />
                    <NFButton type="button" variant="secondary" onClick={() => addInterest()}>
                      <Plus className="size-4" /> Add
                    </NFButton>
                  </div>

                  {interests.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {interests.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nf-primary-subtle)] px-3 py-1 text-xs font-medium text-[var(--nf-primary)]"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() => removeInterest(item)}
                            aria-label={`Remove ${item}`}
                            className="hover:text-[var(--nf-danger)]"
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3">
                    <p className="mb-1.5 text-xs text-[var(--nf-text-muted)]">Quick suggestions:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_INTERESTS.filter(
                        (s) => !interests.some((i) => i.toLowerCase() === s.toLowerCase()),
                      ).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => addInterest(s)}
                          className="rounded-full border border-[var(--nf-border)] bg-[var(--nf-background)] px-2.5 py-1 text-xs text-[var(--nf-text-muted)] hover:border-[var(--nf-primary)] hover:text-[var(--nf-primary)]"
                        >
                          + {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <NFButton type="button" variant="ghost" onClick={() => setEditing(false)}>
                    Cancel
                  </NFButton>
                  <NFButton type="submit" loading={saving}>
                    Save profile
                  </NFButton>
                </div>
              </form>
            </NFCardBody>
          </NFCard>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <NFCard>
              <NFCardHeader title="About me" />
              <NFCardBody>
                {principal.bio ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--nf-text)]">
                    {principal.bio}
                  </p>
                ) : (
                  <p className="text-sm text-[var(--nf-text-muted)]">
                    No bio added yet. Click &ldquo;Edit profile&rdquo; to introduce yourself to your
                    neighbors.
                  </p>
                )}
              </NFCardBody>
            </NFCard>

            <NFCard>
              <NFCardHeader title={`Interests & hobbies (${savedInterests.length})`} />
              <NFCardBody>
                {savedInterests.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {savedInterests.map((item) => (
                      <span
                        key={item}
                        className="rounded-full bg-[var(--nf-primary-subtle)] px-3 py-1 text-xs font-medium text-[var(--nf-primary)]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--nf-text-muted)]">
                    No interests added yet. Share hobbies like reading, yoga, or cricket.
                  </p>
                )}
              </NFCardBody>
            </NFCard>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <NFCard>
            <NFCardHeader title="Account" />
            <NFCardBody>
              <dl className="space-y-3.5 text-sm">
                <Row icon={<Mail />} label="Email">
                  {principal.email}
                </Row>
                <Row icon={<Shield />} label="Scope">
                  {principal.is_super_admin ? "Platform administrator" : (society?.name ?? "—")}
                </Row>
                <Row icon={<Shield />} label="Phone">
                  {principal.phone ?? "Not added"}
                </Row>
                <Row icon={<Shield />} label="Identity">
                  <span className="font-mono text-[12px]">{principal.firebase_uid}</span>
                </Row>
              </dl>
            </NFCardBody>
          </NFCard>

          <NFCard>
            <NFCardHeader
              title="Permissions"
              description={`${principal.permissions.length} permissions granted by your role.`}
            />
            <NFCardBody>
              <div className="nf-scroll max-h-60 overflow-y-auto">
                <div className="flex flex-wrap gap-1.5">
                  {principal.permissions.map((permission) => (
                    <span
                      key={permission}
                      className="rounded-full border border-[var(--nf-border)] bg-[var(--nf-background)] px-2.5 py-1 font-mono text-[11px] text-[var(--nf-text-muted)]"
                    >
                      {permission}
                    </span>
                  ))}
                </div>
              </div>
            </NFCardBody>
          </NFCard>
        </div>
      </div>
    </>
  );
}

function Row({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--nf-radius-sm)] bg-[var(--nf-primary-subtle)] text-[var(--nf-primary)] [&_svg]:size-4"
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-[var(--nf-text-muted)]">{label}</dt>
        <dd className="mt-0.5 break-all text-[var(--nf-text)]">{children}</dd>
      </div>
    </div>
  );
}
