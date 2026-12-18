"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import { preload } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckIcon,
  UserGroupIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  ArrowLeftOnRectangleIcon,
  ArrowLeftIcon,
  EyeIcon,
  PencilSquareIcon,
  XMarkIcon,
  AcademicCapIcon,
  UserIcon,
  UserCircleIcon,
  MapPinIcon,
  CurrencyRupeeIcon,
  HomeModernIcon,
  PhoneIcon,
  EnvelopeIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  PrinterIcon,
  ShieldCheckIcon,
  BuildingLibraryIcon,
  ArrowUpTrayIcon,
  ChatBubbleLeftEllipsisIcon,
  TableCellsIcon,
  CheckBadgeIcon,
  UserPlusIcon,
  XCircleIcon,
  VideoCameraIcon,
  ArrowRightIcon,
  CalendarDaysIcon,
  PhotoIcon,
  CameraIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import * as XLSX from "xlsx";
import { adminApi, applicationDocumentUrl, getPhysicalPhotoUrl, getAdminToken, getStoredAdminUser, getAdminCachedData, setAdminCachedData } from "../../lib/api";
import SignOutModal from "../../components/SignOutModal";
import PageLoader from "../../components/PageLoader";
import VideoSuggestionRecorder from "../../components/VideoSuggestionRecorder";
import AdminSidebar, { AdminTab } from "../../components/AdminSidebar";
import RequestDistrictVolunteerModal from "../../components/admin/RequestDistrictVolunteerModal";

// 5 Mandatory Photos for Physical Verification
const PHYSICAL_PHOTO_SLOTS = [
  { key: "front_view_home", title: "Front view of the home" },
  { key: "inside_home", title: "Inside home" },
  { key: "furniture", title: "Furniture" },
  { key: "with_student", title: "With student" },
  { key: "backward", title: "Backward" },
];

function VideoInterviewSuggestion({ id, saved, onSaved, isPanelist = false, label = "Phase 3 interview suggestion" }: {
  id: string;
  saved: string;
  onSaved: (suggestion: string) => void;
  isPanelist?: boolean;
  label?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const value = draft ?? saved;

  async function save() {
    setSaving(true);
    setMessage("");
    const response = isPanelist
      ? await adminApi.savePanelistSuggestion(id, value.trim())
      : await adminApi.saveVideoInterviewSuggestion(id, value.trim());
    if (response.success) {
      onSaved(value.trim());
      setDraft(null);
      setMessage("Suggestion saved.");
    } else {
      setMessage(response.message || "Could not save the suggestion. Try again.");
    }
    setSaving(false);
  }

  return <fieldset disabled={saving} className="space-y-2 border-t border-black/15 pt-3">
    <label htmlFor="video-interview-suggestion" className="block text-sm font-bold">{label}</label>
    <textarea id="video-interview-suggestion" rows={3} value={value}
      className="w-full rounded-md border border-black/20 p-2 text-sm"
      onChange={event => { setDraft(event.target.value); setMessage(""); }} />
    <VideoSuggestionRecorder applicationId={id} onBusy={setDictating}
      onText={text => { setDraft(previous => [previous ?? saved, text].filter(Boolean).join("\n")); setMessage(""); }} />
    <button type="button" disabled={saving || dictating || !value.trim() || value.trim() === saved}
      className="rounded-md bg-black px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
      onClick={() => void save()}>{saving ? "Saving…" : "Save suggestion"}</button>
    <span role="status" className="ml-2 text-xs">{message}</span>
  </fieldset>;
}

function eventRoster(event: any, directory: any[]) {
  if (!event) return [];
  const byKey = new Map<string, any>();
  const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase();
  for (const person of directory) {
    for (const key of [person.email, person.user_id, person.id]) {
      if (key) byKey.set(normalize(key), person);
    }
  }
  const enrolled = new Map<string, any>();
  const groups = [
    [event.accepted_students ?? event.acceptedStudents, "student"],
    [event.accepted_alumni ?? event.acceptedAlumni, "alumni"],
    [event.accepted_volunteers ?? event.acceptedVolunteers, ""],
    [event.registered_volunteers ?? event.registeredVolunteers, ""],
    [event.participants ?? event.volunteers, ""],
  ] as const;
  for (const [entries, role] of groups) {
    if (!Array.isArray(entries)) continue;
    for (const item of entries) {
      if (!item) continue;
      const entry = typeof item === "string" ? (item.includes("@") ? { email: item } : { id: item }) : item;
      const keys = [entry.email, entry.volunteer_email, entry.user_id, entry.volunteer_id, entry.id];
      const person = keys.map(key => byKey.get(normalize(key))).find(Boolean);
      const email = normalize(entry.email || entry.volunteer_email || person?.email);
      if (!email || enrolled.has(email)) continue;
      enrolled.set(email, {
        ...person, ...entry, id: email, email,
        name: entry.name || person?.name || email,
        role: role || entry.role || person?.role,
      });
    }
  }
  return Array.from(enrolled.values());
}

function isPreviewImage(url: string) {
  return /^data:image\//i.test(url) || /\.(png|jpe?g|gif|webp|avif)(?:$|[?#])/i.test(url);
}

function warmPreview(value: string) {
  const url = applicationDocumentUrl(value);
  if (isPreviewImage(url) && !url.startsWith("data:")) preload(url, { as: "image" });
}

function UploadPreview({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isImage = isPreviewImage(url);
  const [ready, setReady] = useState(false);
  const [source, setSource] = useState(isImage ? url : "");
  const [pdf, setPdf] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (isImage) return;
    const controller = new AbortController();
    let objectUrl = "";
    async function load() {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("Document unavailable");
      const file = await response.blob();
      const isPdf = (await file.slice(0, 5).text()) === "%PDF-";
      if (!isPdf && !file.type.startsWith("image/")) throw new Error("Unsupported format");
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(isPdf ? file.slice(0, file.size, "application/pdf") : file);
      setPdf(isPdf);
      setSource(objectUrl);
    }
    load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, isImage]);

  return (
    <dialog ref={dialog} aria-labelledby="upload-preview-title" onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-2xl max-h-[90vh] rounded-xl border border-black/15 bg-white p-0 shadow-sm backdrop:bg-black/70">
      <div className="flex max-h-[90vh] flex-col overflow-hidden">
        <header className="p-4 sm:p-5 border-b border-black/15 flex items-center justify-between bg-black/5">
          <div className="flex items-center gap-2">
            <DocumentTextIcon className="w-5 h-5 text-brand" />
            <h2 id="upload-preview-title" className="font-heading font-bold text-sm text-black">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            {source && /^(?:https?:|blob:|data:image\/|\/(?!\/))/i.test(source) && (
              <a href={source} target="_blank" rel="noopener noreferrer" title="Open in new window" aria-label="Open in new window"
                className="cursor-pointer p-1.5 text-black/65 hover:text-black hover:bg-black/10 rounded-md">
                <ArrowTopRightOnSquareIcon className="w-4 h-4" />
              </a>
            )}
            <button type="button" autoFocus onClick={onClose} aria-label="Close preview"
              className="cursor-pointer p-1.5 text-black/65 hover:text-black hover:bg-black/10 rounded-md">
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </header>
        <div className="relative p-4 flex-1 overflow-auto flex items-center justify-center bg-black/5 min-h-[min(300px,45vh)]">
          {!ready && !failed && <span role="status" className="absolute text-xs text-black/65">Loading document…</span>}
          {failed ? <p role="alert" className="text-xs text-black/65">This document could not be displayed.</p>
            : source && (pdf ? <iframe title={title} src={source} onLoad={() => setReady(true)}
              className={`w-full h-[65vh] rounded-md border border-black/15 bg-white ${ready ? "" : "invisible"}`} />
              : <img src={source} alt={title} fetchPriority="high" onLoad={() => setReady(true)} onError={() => setFailed(true)}
                className={`max-h-[70vh] w-auto object-contain rounded-md border border-black/15 ${ready ? "" : "invisible"}`} />)}
        </div>
        <footer className="p-3 border-t border-black/15 flex justify-end bg-white">
          <button type="button" onClick={onClose} className="px-5 py-2 bg-black text-white font-heading font-bold text-xs rounded-md cursor-pointer">
            Close Preview
          </button>
        </footer>
      </div>
    </dialog>
  );
}

type ReviewValue = string | number | boolean | null;
type ReviewSection = {
  title: string;
  fields: [string, ReviewValue][];
  table?: { headings: string[]; rows: ReviewValue[][] };
};

function displayAnswer(value: ReviewValue) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value == null || value === "" ? "\u2014" : String(value);
}

const profileHeadings = {
  "Personal details": ["Personal Information", UserIcon],
  "Family details": ["Family Information", HomeModernIcon],
  "Siblings": ["Siblings Information", UserGroupIcon],
  "Address and residence": ["Address Information", MapPinIcon],
  "Education": ["Educational Information", AcademicCapIcon],
} as const;

const profileLabels: Record<string, string> = {
  "Full name": "Student full name", Mobile: "Primary mobile number", WhatsApp: "WhatsApp number",
  Email: "Email address", "Aadhaar number": "Aadhaar card number", Community: "Community / category",
  "Family members": "Family members count", "Family type": "Family structure",
};

function ProfileFields({ fields }: { fields: ReviewSection["fields"] }) {
  return <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 lg:grid-cols-4">
    {fields.map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="block text-[11px] font-medium uppercase text-black/65">{profileLabels[label] || label}</dt>
        <dd className="whitespace-pre-wrap break-words font-bold text-black">
          {label === "Annual family income" && value != null && value !== "" && !isNaN(Number(value)) ? "\u20b9" : ""}{displayAnswer(value)}
        </dd>
      </div>
    ))}
  </dl>;
}

function FamilyDetails({ fields }: { fields: ReviewSection["fields"] }) {
  const values = Object.fromEntries(fields);
  return <>
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {["Father", "Mother", "Guardian"].map(person => {
        const prefix = person + "'s ";
        const income = values[prefix + "annual income"];
        return <div key={person} className="space-y-2 rounded-md border border-black/15 bg-white p-4">
          <div className="flex items-center justify-between gap-2 border-b border-black/15 pb-1.5 text-xs uppercase tracking-wider">
            <strong>{person}'s Particulars</strong>
            <span className="text-right text-[11px] text-black/65">{displayAnswer(values[prefix + (person === "Guardian" ? "relationship" : "employment status")])}</span>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div><dt className="text-[11px] text-black/65">Full Name</dt><dd className="break-words font-bold">{displayAnswer(values[prefix + "name"])}</dd></div>
            <div><dt className="text-[11px] text-black/65">Occupation / Work</dt><dd className="break-words font-bold">{displayAnswer(values[prefix + "occupation"])}</dd></div>
            <div><dt className="text-[11px] text-black/65">Annual Income</dt><dd className="font-mono font-bold">{income != null && income !== "" && !isNaN(Number(income)) ? "\u20b9" : ""}{displayAnswer(income)}</dd></div>
          </dl>
        </div>;
      })}
    </div>
    <div className="border-t border-black/15 pt-4"><ProfileFields fields={[
      ["Annual family income", values["Annual family income"]], ["Family members", values["Family members"]],
      ["Family type", values["Family type"]], ["Family situation", values["Family situation"]],
    ]} /></div>
  </>;
}

function ReviewTable({ section }: { section: ReviewSection }) {
  const table = section.table;
  if (!table) return null;
  if (!table.rows.length) return <p className="text-xs text-black/65">No subject marks recorded.</p>;
  return <div className="overflow-x-auto rounded-md border border-black/15 bg-white">
    <table aria-label={section.title} className="w-full text-left text-xs">
      <thead className="bg-black/5 text-[11px] uppercase"><tr>{table.headings.map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-black/15">{table.rows.map((row, i) => (
        <tr key={i}>{row.map((value, j) => <td key={j} className="px-3 py-2">{displayAnswer(value)}</td>)}</tr>
      ))}</tbody>
    </table>
  </div>;
}

function AdmissionDetails({ sections }: { sections?: ReviewSection[] }) {
  if (!sections) return <p className="text-sm">Application details are unavailable. Refresh to load the saved application.</p>;
  const isEducation = (s: ReviewSection) => s.title.startsWith("Class ") || s.title === "Higher education preferences";
  const education = sections.filter(isEducation);
  return <>{sections.map(section => {
    const academic = isEducation(section);
    if (academic && section !== education[0]) return null;
    const key = academic ? "Education" : section.title;
    const [heading, Icon] = profileHeadings[key as keyof typeof profileHeadings] || [section.title, DocumentTextIcon];
    const fields = section.title === "Personal details"
      ? [...section.fields.filter(([name]) => name !== "Application number"), ...section.fields.filter(([name]) => name === "Application number")]
      : section.fields;
    return <section key={key} className="space-y-4 rounded-lg border border-black/15 bg-black/5 p-5 sm:p-6">
      <h3 className="flex items-center gap-2 border-b border-black/15 pb-3 font-heading text-sm font-bold uppercase tracking-wider">
        <Icon className="h-4 w-4 text-brand" />{heading}
      </h3>
      {academic ? education.map(s => <div key={s.title} className="space-y-3 rounded-md border border-black/15 bg-white p-4 sm:p-5">
        <h4 className="border-b border-black/15 pb-2 text-xs font-bold uppercase tracking-wider">{s.title}</h4>
        <ProfileFields fields={s.fields} /><ReviewTable section={s} />
      </div>) : section.title === "Family details" ? <FamilyDetails fields={fields} />
        : <><ProfileFields fields={fields} /><ReviewTable section={section} /></>}
    </section>;
  })}</>;
}

export default function AdminApplicationsScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Authentication Guard
  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      const target = new URLSearchParams(window.location.search).get("applicantId");
      if (target) sessionStorage.setItem("admin_review_applicant", target);
      router.replace("/admin/login");
    }
  }, [router]);

  // Data states
  const [applications, setApplications] = useState<any[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    submitted: 0,
    draft: 0,
    under_review: 0,
    shortlisted: 0,
    selected: 0,
    rejected: 0,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"priority" | "newest" | "cutoff" | "name">("priority");
  const [activeTab, setActiveTab] = useState<AdminTab>("applications");

  // Detail View state (Full-Page Document View)
  const [selectedApplicant, setSelectedApplicant] = useState<any | null>(null);
  const [isRestoringApplicant, setIsRestoringApplicant] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusUpdateMessage, setStatusUpdateMessage] = useState("");
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState(false);
  const [onlyMyPanelTasks, setOnlyMyPanelTasks] = useState(false);
  const [isAssignPanelModalOpen, setIsAssignPanelModalOpen] = useState(false);
  const [isAssigningPanelists, setIsAssigningPanelists] = useState(false);
  const [panelAssignError, setPanelAssignError] = useState("");
  const [panelSubAdmins, setPanelSubAdmins] = useState<any[]>([]);
  const [selectedSubAdminEmail, setSelectedSubAdminEmail] = useState("");
  const [panelEventId, setPanelEventId] = useState("");
  const [selectedPanelAlumni, setSelectedPanelAlumni] = useState<string[]>([]);
  const [isOrientationModalOpen, setIsOrientationModalOpen] = useState(false);
  const [isSchedulingOrientation, setIsSchedulingOrientation] = useState(false);
  const [isGeneratingOrientationLink, setIsGeneratingOrientationLink] = useState(false);
  const [orientationError, setOrientationError] = useState("");
  const [orientationForm, setOrientationForm] = useState({
    applicationIds: [] as string[],
    date: "",
    startTime: "15:00",
    endTime: "16:00",
    meetLink: "",
  });
  const currentAdmin = useMemo(() => getStoredAdminUser(), []);
  const currentAdminEmail = String(currentAdmin?.email || "").trim().toLowerCase();
  const [isCloseAdmitModalOpen, setIsCloseAdmitModalOpen] = useState(false);
  const [isClosingApplication, setIsClosingApplication] = useState(false);
  const [admitError, setAdmitError] = useState("");
  const [admitForm, setAdmitForm] = useState({
    collegeName: "",
    department: "",
    collegeLocation: "",
    currentYear: "1st Year",
    closingRemarks: "",
    admissionDocument: "",
    admissionDocumentName: "",
  });

  // Volunteer Suggestions & Sync States
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [googleSheetUrl, setGoogleSheetUrl] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState("");
  const [editingVolunteerId, setEditingVolunteerId] = useState<string | null>(null);
  const [volunteerNoteInput, setVolunteerNoteInput] = useState("");
  const [volunteerStudentDescriptionInput, setVolunteerStudentDescriptionInput] = useState("");
  const [adminPhysicalPhotos, setAdminPhysicalPhotos] = useState<Record<string, string>>({});
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [isSavingVolunteerNote, setIsSavingVolunteerNote] = useState(false);

  // Helper for admin photo upload & compression
  const compressAdminImage = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new (window as any).Image();
        img.onload = () => {
          const maxDim = 1200;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.75));
        };
        img.onerror = () => resolve(e.target?.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  };

  const handleAdminPhotoUpload = async (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await compressAdminImage(file);
      setAdminPhysicalPhotos((prev) => ({ ...prev, [key]: base64 }));
    } catch (err) {
      console.error("Admin photo upload error:", err);
    }
  };

  const handleAdminRemovePhoto = (key: string) => {
    setAdminPhysicalPhotos((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Volunteer Televerification & Physical Verification Assignment Modal States
  const [isAssignVolunteerModalOpen, setIsAssignVolunteerModalOpen] = useState(false);
  const [isRequestDistrictModalOpen, setIsRequestDistrictModalOpen] = useState(false);
  const [assignVolunteerPhase, setAssignVolunteerPhase] = useState<"televerification" | "physical">("televerification");
  const [volunteersList, setVolunteersList] = useState<any[]>([]);
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const rosterRequest = useRef(0);
  const [rosterError, setRosterError] = useState("");
  const [isLoadingVolunteers, setIsLoadingVolunteers] = useState(false);
  const [volunteerSearchQuery, setVolunteerSearchQuery] = useState("");
  const [volunteerRoleFilter, setVolunteerRoleFilter] = useState<"all" | "alumni" | "student">("all");
  const [selectedVolunteerId, setSelectedVolunteerId] = useState<string | null>(null);
  const [isAssigningVolunteer, setIsAssigningVolunteer] = useState(false);

  // Reject Application Modal States
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);
  const [interviewLocation, setInterviewLocation] = useState<string | null>(null);
  const [isAdvancingPhase, setIsAdvancingPhase] = useState(false);

  const openVolunteerAssignment = async (phase: "televerification" | "physical" = "televerification") => {
    setAssignVolunteerPhase(phase);
    setSelectedVolunteerId(null);
    setVolunteerSearchQuery("");
    setVolunteerRoleFilter("all");
    setRosterError("");

    const findMatchingPhysicalEvent = (evList: any[], volDir: any[]) =>
      evList.find((ev: any) =>
        eventRoster(ev, volDir).some((v: any) => {
          const m = getVolunteerLocationMatch(v);
          return m.volAvailable && m.districtMatch;
        })
      );

    const cachedEvents = eventsList.length > 0 ? eventsList : getAdminCachedData<any[]>("volunteer_events") || [];
    const cachedVolunteers = volunteersList.length > 0 ? volunteersList : getAdminCachedData<any[]>("registered_volunteers") || [];

    if (cachedEvents.length > 0) {
      setEventsList(cachedEvents);
      if (cachedVolunteers.length > 0) setVolunteersList(cachedVolunteers);

      if (phase === "physical") {
        const matchedEv = findMatchingPhysicalEvent(cachedEvents, cachedVolunteers);
        if (!matchedEv) {
          setIsRequestDistrictModalOpen(true);
          return;
        }
        const previous = selectedApplicant?.physical_event_id;
        const prevValid = cachedEvents.some(
          (ev: any) =>
            String(ev.id) === String(previous) &&
            eventRoster(ev, cachedVolunteers).some((v: any) => {
              const m = getVolunteerLocationMatch(v);
              return m.volAvailable && m.districtMatch;
            })
        );
        setSelectedEventId(prevValid ? String(previous) : String(matchedEv.id));
      } else {
        const previous = selectedApplicant?.tele_event_id;
        setSelectedEventId(cachedEvents.some((ev: any) => String(ev.id) === String(previous)) ? String(previous) : "");
      }
      setIsLoadingVolunteers(false);
      setIsAssignVolunteerModalOpen(true);
    } else {
      setSelectedEventId("");
      setIsLoadingVolunteers(true);
      if (phase !== "physical") setIsAssignVolunteerModalOpen(true);
    }

    const request = ++rosterRequest.current;
    try {
      const [events, directory] = await Promise.all([
        adminApi.getEvents(), adminApi.getRegisteredVolunteers().catch(() => null),
      ]);
      if (request !== rosterRequest.current) return;
      if (!events.success || !Array.isArray(events.data)) throw new Error("Could not load event enrollments.");
      const dirData = directory?.success && Array.isArray(directory.data) ? directory.data : cachedVolunteers;
      setEventsList(events.data);
      setAdminCachedData("volunteer_events", events.data);
      if (directory?.success && Array.isArray(directory.data)) {
        setVolunteersList(directory.data);
        setAdminCachedData("registered_volunteers", directory.data);
      }

      if (phase === "physical") {
        const matchedEv = findMatchingPhysicalEvent(events.data, dirData);
        if (!matchedEv) {
          setIsAssignVolunteerModalOpen(false);
          setIsRequestDistrictModalOpen(true);
          return;
        }
        const previous = selectedApplicant?.physical_event_id;
        const prevValid = events.data.some(
          (ev: any) =>
            String(ev.id) === String(previous) &&
            eventRoster(ev, dirData).some((v: any) => {
              const m = getVolunteerLocationMatch(v);
              return m.volAvailable && m.districtMatch;
            })
        );
        setSelectedEventId(prevValid ? String(previous) : String(matchedEv.id));
        setIsAssignVolunteerModalOpen(true);
      } else {
        const previous = selectedApplicant?.tele_event_id;
        if (events.data.some((ev: any) => String(ev.id) === String(previous))) {
          setSelectedEventId(String(previous));
        }
      }
    } catch {
      if (request === rosterRequest.current && cachedEvents.length === 0) {
        setRosterError("Could not load event enrollments. Close and reopen to try again.");
        setIsAssignVolunteerModalOpen(true);
      }
    } finally {
      if (request === rosterRequest.current) setIsLoadingVolunteers(false);
    }
  };

  const selectedApplicantRef = useRef<any | null>(null);
  useEffect(() => {
    selectedApplicantRef.current = selectedApplicant;
  }, [selectedApplicant]);

  // Fetch all applications
  const fetchApplications = async () => {
    setIsRefreshing(true);
    setErrorMessage("");
    try {
      const res = await adminApi.getApplications();
      if (res.success && res.data) {
        setApplications(res.data);
        setAdminCachedData("applications", res);
        if (res.stats) setStats(res.stats);

        // Check if an applicant ID was in the URL or sessionStorage or currently selected
        const currentTargetId =
          searchParams?.get("applicantId") ||
          searchParams?.get("id") ||
          (typeof window !== "undefined" ? sessionStorage.getItem("admin_selected_applicant_id") : null) ||
          selectedApplicantRef.current?.id ||
          selectedApplicantRef.current?.application_number;

        if (currentTargetId) {
          const found = res.data.find(
            (a: any) =>
              String(a.id) === String(currentTargetId) ||
              String(a.application_number) === String(currentTargetId)
          );
          if (found) {
            setSelectedApplicant(found);
          } else {
            // Try fetching by ID directly if not in list
            try {
              const singleRes = await adminApi.getApplicationById(currentTargetId);
              if (singleRes.success && singleRes.data) {
                setSelectedApplicant(singleRes.data);
              }
            } catch {
              // Ignore if not found
            }
          }
        }
      } else {
        setErrorMessage(res.message || "Failed to load applications");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Network error loading applications");
    } finally {
      setIsRefreshing(false);
      setIsRestoringApplicant(false);
    }
  };

  useEffect(() => {
    const urlApplicantId =
      searchParams?.get("applicantId") ||
      searchParams?.get("id") ||
      (typeof window !== "undefined" ? sessionStorage.getItem("admin_selected_applicant_id") : null);

    if (urlApplicantId) {
      setIsRestoringApplicant(true);
    }

    const cachedApplications = getAdminCachedData<any>("applications")?.data;
    if (cachedApplications) setApplications(cachedApplications);

    const cachedEvents = getAdminCachedData<any[]>("volunteer_events");
    if (cachedEvents) setEventsList(cachedEvents);
    const cachedVolunteers = getAdminCachedData<any[]>("registered_volunteers");
    if (cachedVolunteers) setVolunteersList(cachedVolunteers);

    // Preload events & volunteers in the background so Assign Volunteer opens instantly
    Promise.all([
      adminApi.getEvents().catch(() => null),
      adminApi.getRegisteredVolunteers().catch(() => null),
    ]).then(([evRes, volRes]) => {
      if (evRes?.success && Array.isArray(evRes.data)) {
        setEventsList(evRes.data);
        setAdminCachedData("volunteer_events", evRes.data);
      }
      if (volRes?.success && Array.isArray(volRes.data)) {
        setVolunteersList(volRes.data);
        setAdminCachedData("registered_volunteers", volRes.data);
      }
    });

    fetchApplications();

    const handleFocus = () => {
      fetchApplications();
    };
    window.addEventListener("focus", handleFocus);

    const interval = setInterval(() => {
      fetchApplications();
    }, 10000);

    return () => {
      window.removeEventListener("focus", handleFocus);
      clearInterval(interval);
    };
  }, [searchParams]);

  // Helper to open applicant details and persist in URL & sessionStorage
  const handleSelectApplicant = (app: any) => {
    setSelectedApplicant(app);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("admin_selected_applicant_id", app.id);
      const url = new URL(window.location.href);
      url.searchParams.set("applicantId", app.id);
      window.history.replaceState({}, "", url.toString());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Helper to close applicant details and remove from URL & sessionStorage
  const handleCloseApplicant = () => {
    setSelectedApplicant(null);
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("admin_selected_applicant_id");
      const url = new URL(window.location.href);
      url.searchParams.delete("applicantId");
      url.searchParams.delete("id");
      window.history.replaceState({}, "", url.toString());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Unique district list for filter dropdown
  const districtList = useMemo(() => {
    const set = new Set<string>();
    applications.forEach((a) => {
      if (a.district && a.district.trim()) {
        set.add(a.district.trim());
      }
    });
    return Array.from(set).sort();
  }, [applications]);

  // Filter & Search logic
  const filteredApplications = useMemo(() => {
    let result = [...applications];

    // Status filter
    if (onlyMyPanelTasks && currentAdminEmail) {
      result = result.filter((a) => String(a.panel_subadmin_email || "").trim().toLowerCase() === currentAdminEmail);
    }
    if (statusFilter !== "all") {
      result = result.filter((a) => a.status === statusFilter);
    }

    // District filter
    if (districtFilter !== "all") {
      result = result.filter(
        (a) => a.district && a.district.toLowerCase() === districtFilter.toLowerCase()
      );
    }

    // Priority Recommendation filter
    if (priorityFilter !== "all") {
      result = result.filter((a) => a.priority_tier === priorityFilter);
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (a) =>
          a.full_name?.toLowerCase().includes(q) ||
          a.application_number?.toLowerCase().includes(q) ||
          a.mobile_number?.includes(q) ||
          a.email?.toLowerCase().includes(q) ||
          a.district?.toLowerCase().includes(q) ||
          a.preferred_branch?.toLowerCase().includes(q)
      );
    }

    // Sorting
    result.sort((a, b) => {
      if (sortBy === "priority") {
        const rankA = Number(a.priority_rank ?? 9);
        const rankB = Number(b.priority_rank ?? 9);
        if (rankA !== rankB) return rankA - rankB;
        const scoreA = Number(a.priority_score ?? 0);
        const scoreB = Number(b.priority_score ?? 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === "cutoff") {
        const cutoffA = parseFloat(a.twelfth_cutoff ?? a.engineering_cutoff ?? a.paramedical_cutoff ?? a.Twelfth_cutoff) || 0;
        const cutoffB = parseFloat(b.twelfth_cutoff ?? b.engineering_cutoff ?? b.paramedical_cutoff ?? b.Twelfth_cutoff) || 0;
        return cutoffB - cutoffA;
      }
      if (sortBy === "name") {
        return (a.full_name || "").localeCompare(b.full_name || "");
      }
      // Newest first default
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return result;
  }, [applications, statusFilter, districtFilter, priorityFilter, searchQuery, sortBy, onlyMyPanelTasks, currentAdminEmail]);

  // Handle Status Update
  const handleStatusChange = async (appId: string, newStatus: string) => {
    try {
      setIsUpdatingStatus(true);
      const res = await adminApi.updateStatus(appId, newStatus);

      if (res.success) {
        setApplications((prev) =>
          prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a))
        );
        if (selectedApplicant && selectedApplicant.id === appId) {
          setSelectedApplicant((prev: any) => ({ ...prev, status: newStatus }));
        }
        setStatusUpdateMessage(`Application status updated to ${newStatus.toUpperCase()}`);
        setTimeout(() => setStatusUpdateMessage(""), 4000);
      } else {
        alert(res.message || "Failed to update status");
      }
    } catch (err: any) {
      alert("Error updating application status: " + err.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Load registered volunteers from backend (with default fallback)
  const selectedEvent = eventsList.find(event => String(event.id) === selectedEventId);
  const enrolledVolunteers = useMemo(() => eventRoster(selectedEvent, volunteersList), [selectedEvent, volunteersList]);
  const getVolunteerLocationMatch = (vol: any) => {
    const appDistrict = String(selectedApplicant?.district || "").trim().toLowerCase();
    const appVillage = String(selectedApplicant?.village_town || selectedApplicant?.villageTown || "").trim().toLowerCase();
    const appPin = String(selectedApplicant?.pincode || "").trim();

    const volAvailable = vol?.available_for_physical !== false;
    const volDistrict = String(vol?.base_district || vol?.district || "").trim().toLowerCase();
    const volCovered = String(vol?.covered_locations || "").trim().toLowerCase();
    const volPin = String(vol?.pincode || "").trim();

    const coveredTokens = volCovered
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);

    const exactVillageMatch =
      Boolean(appVillage) &&
      (coveredTokens.some((t: string) => t.includes(appVillage) || appVillage.includes(t)) ||
        (volDistrict && volDistrict === appVillage));
    const exactPinMatch = Boolean(appPin && volPin && (volPin === appPin || volPin.slice(0, 4) === appPin.slice(0, 4)));
    const districtMatch =
      Boolean(appDistrict) &&
      ((volDistrict && (volDistrict === appDistrict || volDistrict.includes(appDistrict) || appDistrict.includes(volDistrict))) ||
        coveredTokens.some((t: string) => t.includes(appDistrict)));

    let score = volAvailable ? 1 : 0;
    let label = volAvailable ? "Available" : "Unavailable";
    let tone: "exact" | "district" | "available" | "unavailable" = volAvailable ? "available" : "unavailable";

    if (volAvailable && districtMatch && (exactVillageMatch || exactPinMatch)) {
      score = 3;
      label = exactPinMatch && !exactVillageMatch ? "District & PIN Match" : "District & Village Match";
      tone = "exact";
    } else if (volAvailable && districtMatch) {
      score = 2;
      label = "Same District Match";
      tone = "district";
    }

    return { score, label, tone, volAvailable, districtMatch };
  };

  const filteredVolunteers = useMemo(() => {
    let list = [...enrolledVolunteers];
    if (assignVolunteerPhase === "physical") {
      list = list.filter((v) => {
        const m = getVolunteerLocationMatch(v);
        return m.volAvailable && m.districtMatch;
      });
    }
    if (volunteerRoleFilter !== "all") {
      list = list.filter((v) => v.role?.toLowerCase() === volunteerRoleFilter);
    }
    if (volunteerSearchQuery.trim()) {
      const q = volunteerSearchQuery.toLowerCase().trim();
      list = list.filter(
        (v) =>
          v.name?.toLowerCase().includes(q) ||
          v.email?.toLowerCase().includes(q) ||
          v.phone?.includes(q) ||
          v.company?.toLowerCase().includes(q) ||
          v.college?.toLowerCase().includes(q) ||
          v.designation?.toLowerCase().includes(q) ||
          v.department?.toLowerCase().includes(q) ||
          v.base_district?.toLowerCase().includes(q) ||
          v.covered_locations?.toLowerCase().includes(q) ||
          v.pincode?.includes(q)
      );
    }
    if (assignVolunteerPhase === "physical") {
      list.sort((a, b) => getVolunteerLocationMatch(b).score - getVolunteerLocationMatch(a).score);
    }
    return list;
  }, [enrolledVolunteers, volunteerRoleFilter, volunteerSearchQuery, assignVolunteerPhase, selectedApplicant]);

  // Handle Volunteer Assignment
  const handleAssignVolunteer = async () => {
    if (!selectedApplicant || !selectedVolunteerId) return;
    const vol = filteredVolunteers.find(v => v.id === selectedVolunteerId);
    if (!vol || !selectedEvent) return;

    setIsAssigningVolunteer(true);
    try {
      const volAffiliation = vol.company || vol.college || (vol.role === "alumni" ? "Maatram Alumni Network" : "Maatram Student");
      const volRole = vol.role === "alumni" ? "Alumni Volunteer" : "Student Volunteer";

      const selectedEv = selectedEvent;
      const eventIdToAssign = selectedEv ? String(selectedEv.id) : undefined;
      const eventTitleToAssign = selectedEv ? (selectedEv.title || selectedEv.name) : undefined;

      if (assignVolunteerPhase === "physical") {
        const nextStatus = "physical_verification_in_progress";
        const result = await adminApi.assignVolunteer(selectedApplicant.id, {
          phase: "physical",
          name: vol.name,
          email: vol.email || "",
          phone: vol.phone || "",
          role: volRole,
          affiliation: volAffiliation,
          eventId: eventIdToAssign,
          eventTitle: eventTitleToAssign,
        });
        if (!result.success) throw new Error(result.message || "Assignment failed.");

        const updatedApp = {
          ...selectedApplicant,
          status: nextStatus,
          current_stage: "Phase 2: Physical Verification",
          stage_status: "Physical Verification In Progress",
          physical_volunteer_name: vol.name,
          physical_volunteer_email: vol.email || "",
          physical_volunteer_phone: vol.phone || "",
          physical_volunteer_role: volRole,
          physical_volunteer_affiliation: volAffiliation,
          physical_event_id: eventIdToAssign || selectedApplicant.physical_event_id,
          physical_event_title: eventTitleToAssign || selectedApplicant.physical_event_title,
          event_id: eventIdToAssign || selectedApplicant.event_id,
          event_title: eventTitleToAssign || selectedApplicant.event_title,
        };

        setSelectedApplicant(updatedApp);
        setApplications((prev) =>
          prev.map((a) => (a.id === selectedApplicant.id ? updatedApp : a))
        );

        if (typeof window !== "undefined") {
          const keysToSync = [
            selectedApplicant.email,
            selectedApplicant.mobile_number,
            selectedApplicant.user_id,
            selectedApplicant.id,
            selectedApplicant.application_number,
          ].filter(Boolean);

          keysToSync.forEach((k) => {
            window.localStorage.setItem(`maatram_application_status_${k}`, nextStatus);
            window.localStorage.setItem(`maatram_application_stage_${k}`, "Phase 2: Physical Verification");
            window.localStorage.setItem(`maatram_application_stagestatus_${k}`, "Physical Verification In Progress");
          });
          window.localStorage.setItem("maatram_application_status_latest", nextStatus);
          window.localStorage.setItem("maatram_application_stage_latest", "Phase 2: Physical Verification");
          window.localStorage.setItem("maatram_application_stagestatus_latest", "Physical Verification In Progress");
        }

        setStatusUpdateMessage(`Volunteer ${vol.name} successfully assigned for Physical Verification!`);
      } else {
        let nextStatus = selectedApplicant.status;
        if (selectedApplicant.status === "submitted" || selectedApplicant.status === "draft") {
          nextStatus = "under_review";
        }

        const result = await adminApi.assignVolunteer(selectedApplicant.id, {
          phase: "tele",
          name: vol.name,
          email: vol.email || "",
          phone: vol.phone || "",
          role: volRole,
          affiliation: volAffiliation,
          eventId: eventIdToAssign,
          eventTitle: eventTitleToAssign,
        });
        if (!result.success) throw new Error(result.message || "Assignment failed.");

        const updatedApp = {
          ...selectedApplicant,
          status: nextStatus,
          current_stage: "Phase 1: Televerification",
          stage_status: "Televerification In Progress",
          volunteer_name: vol.name,
          tele_volunteer_name: vol.name,
          tele_volunteer_email: vol.email || "",
          tele_volunteer_phone: vol.phone || "",
          tele_volunteer_role: volRole,
          tele_volunteer_affiliation: volAffiliation,
          tele_event_id: eventIdToAssign || selectedApplicant.tele_event_id,
          tele_event_title: eventTitleToAssign || selectedApplicant.tele_event_title,
          event_id: eventIdToAssign || selectedApplicant.event_id,
          event_title: eventTitleToAssign || selectedApplicant.event_title,
        };

        setSelectedApplicant(updatedApp);
        setApplications((prev) =>
          prev.map((a) => (a.id === selectedApplicant.id ? updatedApp : a))
        );

        if (typeof window !== "undefined") {
          const keysToSync = [
            selectedApplicant.email,
            selectedApplicant.mobile_number,
            selectedApplicant.user_id,
            selectedApplicant.id,
            selectedApplicant.application_number,
          ].filter(Boolean);

          keysToSync.forEach((k) => {
            window.localStorage.setItem(`maatram_application_status_${k}`, nextStatus);
            window.localStorage.setItem(`maatram_application_stage_${k}`, "Phase 1: Televerification");
            window.localStorage.setItem(`maatram_application_stagestatus_${k}`, "Televerification In Progress");
          });
          window.localStorage.setItem("maatram_application_status_latest", nextStatus);
          window.localStorage.setItem("maatram_application_stage_latest", "Phase 1: Televerification");
          window.localStorage.setItem("maatram_application_stagestatus_latest", "Televerification In Progress");
        }

        setStatusUpdateMessage(`Volunteer ${vol.name} successfully assigned for Televerification!`);
      }

      setTimeout(() => setStatusUpdateMessage(""), 5000);
      setIsAssignVolunteerModalOpen(false);
      setSelectedVolunteerId(null);
    } catch (err: any) {
      alert("Error assigning volunteer: " + (err.message || "Unknown error"));
    } finally {
      setIsAssigningVolunteer(false);
    }
  };

  // Helper to determine the next phase action based on current applicant status:
  // Phase 1: Televerification
  // Phase 2: Physical Verification
  // Phase 3: Video Call Interview
  // Phase 4: Direct Interview (Final Stage)
  const getNextPhaseAction = (status: string) => {
    switch (status) {
      case "submitted":
      case "under_review":
      case "draft":
        return {
          nextStatus: "telephonic_done",
          buttonText: "Move to Phase 2 (Physical Verification)",
          icon: HomeModernIcon,
          badgeText: "Phase 1: Televerification Cleared",
          nextStage: "Phase 2: Physical Verification",
          nextStageStatus: "Waiting for Physical Verification",
        };
      case "telephonic_done":
      case "televerification_done":
      case "physical_verification_in_progress":
        return {
          nextStatus: "physical_verification_done",
          buttonText: "Move to Phase 3 (Video Call Interview)",
          icon: VideoCameraIcon,
          badgeText: "Phase 2: Physical Verification Cleared",
          nextStage: "Phase 3: Video Call Interview",
          nextStageStatus: "Waiting for Video Call Interview",
        };
      case "physical_verification_done":
      case "home_visit_done":
        return {
          nextStatus: "orientation_scheduled",
          buttonText: "Schedule Online Orientation",
          icon: CalendarDaysIcon,
          badgeText: "Phase 2: Physical Verification Cleared",
          nextStage: "Online Orientation",
          nextStageStatus: "Orientation Scheduled",
        };
      case "orientation_scheduled":
        return {
          nextStatus: "video_interview_in_progress",
          buttonText: "Move to Phase 3 (Video Call Interview)",
          icon: VideoCameraIcon,
          badgeText: "Online Orientation Scheduled",
          nextStage: "Phase 3: Video Call Interview",
          nextStageStatus: "Ready for Panel Assignment",
        };
      case "video_interview_in_progress":
        return {
          nextStatus: "video_interview_done",
          buttonText: "Move to Phase 4 (Direct Interview - Final Stage)",
          icon: BuildingLibraryIcon,
          badgeText: "Phase 3: Video Call Interview Cleared",
          nextStage: "Phase 4: Direct Interview",
          nextStageStatus: "Waiting for Direct Interview (Final Stage)",
        };
      case "video_interview_done":
      case "shortlisted":
      case "direct_interview_in_progress":
      case "direct_interview_done":
        return {
          nextStatus: "selected",
          buttonText: "Confirm Final Admission",
          icon: CheckBadgeIcon,
          badgeText: "Phase 4: Direct Interview Cleared",
          nextStage: "Final Selection",
          nextStageStatus: "Admission Confirmed",
        };
      default:
        return null;
    }
  };

  const openAssignPanelistsModal = async () => {
    if (!selectedApplicant) return;
    setPanelAssignError("");
    setSelectedSubAdminEmail(selectedApplicant.panel_subadmin_email || "");
    setPanelEventId(selectedApplicant.panel_event_id || "");
    const existingAlumni = [selectedApplicant.panel_alumni_1_email, selectedApplicant.panel_alumni_2_email]
      .map((e) => String(e || "").trim().toLowerCase())
      .filter(Boolean);
    setSelectedPanelAlumni(existingAlumni);
    setIsAssignPanelModalOpen(true);

    try {
      const [adminsRes, eventsRes, volRes] = await Promise.all([
        adminApi.getPanelistAdmins().catch(() => null),
        eventsList.length ? Promise.resolve({ success: true, data: eventsList }) : adminApi.getEvents().catch(() => null),
        volunteersList.length ? Promise.resolve({ success: true, data: volunteersList }) : adminApi.getRegisteredVolunteers().catch(() => null),
      ]);
      if (adminsRes?.success && Array.isArray(adminsRes.data)) {
        setPanelSubAdmins(adminsRes.data);
      }
      if (eventsRes?.success && Array.isArray(eventsRes.data) && eventsList.length === 0) {
        setEventsList(eventsRes.data);
      }
      if (volRes?.success && Array.isArray(volRes.data) && volunteersList.length === 0) {
        setVolunteersList(volRes.data);
      }
    } catch { }
  };

  const panelAlumniCandidates = useMemo(() => {
    const selectedEv = eventsList.find((ev) => String(ev.id) === String(panelEventId));
    if (selectedEv) {
      const roster = eventRoster(selectedEv, volunteersList);
      return roster.filter((v) => String(v.role || "").toLowerCase() === "alumni");
    }
    return volunteersList.filter((v) => String(v.role || "").toLowerCase() === "alumni");
  }, [eventsList, volunteersList, panelEventId]);

  const togglePanelAlumni = (email: string) => {
    const clean = email.trim().toLowerCase();
    setSelectedPanelAlumni((prev) => {
      if (prev.includes(clean)) return prev.filter((e) => e !== clean);
      if (prev.length >= 2) return [prev[1], clean];
      return [...prev, clean];
    });
  };

  const handleAssignPanelists = async () => {
    if (!selectedApplicant || isAssigningPanelists) return;
    const subAdmin = panelSubAdmins.find((a) => String(a.email).trim().toLowerCase() === selectedSubAdminEmail.trim().toLowerCase());
    if (!subAdmin) {
      setPanelAssignError("Please select 1 Sub-Admin for the panel.");
      return;
    }
    if (selectedPanelAlumni.length !== 2) {
      setPanelAssignError("Please select exactly 2 Alumni panelists.");
      return;
    }
    const a1 = panelAlumniCandidates.find((v) => String(v.email).trim().toLowerCase() === selectedPanelAlumni[0]) || { name: selectedPanelAlumni[0], email: selectedPanelAlumni[0] };
    const a2 = panelAlumniCandidates.find((v) => String(v.email).trim().toLowerCase() === selectedPanelAlumni[1]) || { name: selectedPanelAlumni[1], email: selectedPanelAlumni[1] };

    setIsAssigningPanelists(true);
    setPanelAssignError("");
    try {
      const res = await adminApi.assignPanelists(selectedApplicant.id, {
        subAdmin: { id: subAdmin.id, name: subAdmin.name, email: subAdmin.email },
        alumni1: { name: a1.name || a1.email, email: a1.email },
        alumni2: { name: a2.name || a2.email, email: a2.email },
        eventId: panelEventId || undefined,
      });
      if (res.success) {
        const updatedApp = { ...selectedApplicant, ...(res.data || {}), status: "video_interview_in_progress" };
        setSelectedApplicant(updatedApp);
        setApplications((prev) => prev.map((a) => (a.id === selectedApplicant.id ? updatedApp : a)));
        setIsAssignPanelModalOpen(false);
        setStatusUpdateMessage("3-member Phase 3 Panel (1 Sub-Admin + 2 Alumni) assigned!");
        setTimeout(() => setStatusUpdateMessage(""), 4000);
      } else {
        setPanelAssignError(res.message || "Failed to assign panelists.");
      }
    } catch (err: any) {
      setPanelAssignError(err?.message || "Failed to assign panelists.");
    } finally {
      setIsAssigningPanelists(false);
    }
  };

  const generateOrientationLinkNow = async (dateVal: string, startVal: string, endVal: string) => {
    setIsGeneratingOrientationLink(true);
    try {
      const startAt = new Date(`${dateVal}T${startVal}:00`);
      const endAt = new Date(`${dateVal}T${endVal}:00`);
      const res = await adminApi.generateOrientationMeetLink({
        startAt: Number.isNaN(startAt.getTime()) ? undefined : startAt.toISOString(),
        endAt: Number.isNaN(endAt.getTime()) ? undefined : endAt.toISOString(),
      });
      if (res.success && (res as any).meetLink) {
        setOrientationForm((p) => ({ ...p, meetLink: (res as any).meetLink }));
      } else if (res.success && res.data?.meetLink) {
        setOrientationForm((p) => ({ ...p, meetLink: res.data.meetLink }));
      }
    } catch { }
    finally {
      setIsGeneratingOrientationLink(false);
    }
  };

  const openOrientationModal = (targetIds?: string[]) => {
    const ids =
      targetIds && targetIds.length > 0
        ? targetIds
        : applications
          .filter((a) => a.status === "physical_verification_done" || a.status === "home_visit_done")
          .map((a) => a.id);
    const today = new Date().toISOString().split("T")[0];
    const existingLink = selectedApplicant?.orientation_meet_link || "";
    setOrientationError("");
    setOrientationForm({
      applicationIds: ids,
      date: today,
      startTime: "15:00",
      endTime: "16:00",
      meetLink: existingLink,
    });
    setIsOrientationModalOpen(true);
    if (!existingLink) {
      void generateOrientationLinkNow(today, "15:00", "16:00");
    }
  };

  const handleScheduleOrientation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSchedulingOrientation) return;
    if (orientationForm.applicationIds.length === 0) {
      setOrientationError("Select at least one applicant for orientation.");
      return;
    }
    const startAt = new Date(`${orientationForm.date}T${orientationForm.startTime}:00`);
    const endAt = new Date(`${orientationForm.date}T${orientationForm.endTime}:00`);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
      setOrientationError("End time must be after start time.");
      return;
    }

    setIsSchedulingOrientation(true);
    setOrientationError("");
    try {
      const res = await adminApi.scheduleOrientation({
        applicationIds: orientationForm.applicationIds,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        meetLink: orientationForm.meetLink.trim() || undefined,
      });
      if (res.success) {
        const updatedMap = new Map<string, any>();
        (Array.isArray(res.data) ? res.data : []).forEach((item: any) => {
          if (item?.id) updatedMap.set(item.id, item);
        });
        setApplications((prev) =>
          prev.map((a) => (updatedMap.has(a.id) ? { ...a, ...updatedMap.get(a.id), status: "orientation_scheduled" } : a))
        );
        if (selectedApplicant && updatedMap.has(selectedApplicant.id)) {
          setSelectedApplicant((prev: any) => (prev ? { ...prev, ...updatedMap.get(prev.id), status: "orientation_scheduled" } : prev));
        }
        setIsOrientationModalOpen(false);
        setStatusUpdateMessage(`Online Orientation scheduled for ${updatedMap.size} applicant(s).`);
        setTimeout(() => setStatusUpdateMessage(""), 4500);
      } else {
        setOrientationError(res.message || "Failed to schedule orientation.");
      }
    } catch (err: any) {
      setOrientationError(err?.message || "Failed to schedule orientation.");
    } finally {
      setIsSchedulingOrientation(false);
    }
  };

  // Handle Move to Next Phase (Sequential progression across 4 phases)
  const handleMoveNextPhase = () => {
    if (!selectedApplicant) return;
    const nextStatus = getNextPhaseAction(selectedApplicant.status)?.nextStatus;
    if (nextStatus === "orientation_scheduled") {
      openOrientationModal([selectedApplicant.id]);
      return;
    }
    if (nextStatus === "video_interview_done") {
      setInterviewLocation(selectedApplicant.direct_interview_location || "");
      return;
    }
    if (nextStatus === "selected") {
      setAdmitError("");
      setAdmitForm({
        collegeName: selectedApplicant.admitted_college || selectedApplicant.preferred_college || "",
        department: selectedApplicant.admitted_department || selectedApplicant.preferred_course || "",
        collegeLocation: selectedApplicant.admitted_location || selectedApplicant.district || "",
        currentYear: selectedApplicant.admitted_year || "1st Year",
        closingRemarks: selectedApplicant.admission_closing_remarks || "",
        admissionDocument: "",
        admissionDocumentName: "",
      });
      setIsCloseAdmitModalOpen(true);
      return;
    }
    void advancePhase();
  };

  const handleAdmissionDocUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setAdmitError("Document size must be 10 MB or less.");
      return;
    }
    setAdmitError("");
    const reader = new FileReader();
    reader.onload = () => {
      setAdmitForm((prev) => ({
        ...prev,
        admissionDocument: String(reader.result || ""),
        admissionDocumentName: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleCloseAndAdmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApplicant || isClosingApplication) return;
    if (!admitForm.collegeName.trim() || !admitForm.department.trim() || !admitForm.collegeLocation.trim()) {
      setAdmitError("Please fill in College Name, Department, and College Location.");
      return;
    }
    if (!admitForm.admissionDocument) {
      setAdmitError("Please upload the student's admission / allotment document.");
      return;
    }

    setIsClosingApplication(true);
    setAdmitError("");
    try {
      const res = await adminApi.admitAndCloseApplication(selectedApplicant.id, {
        collegeName: admitForm.collegeName.trim(),
        department: admitForm.department.trim(),
        collegeLocation: admitForm.collegeLocation.trim(),
        currentYear: admitForm.currentYear.trim() || "1st Year",
        closingRemarks: admitForm.closingRemarks.trim(),
        admissionDocument: admitForm.admissionDocument,
        admissionDocumentName: admitForm.admissionDocumentName,
      });

      if (res.success) {
        const respData = res.data || {};
        const updatedApp = {
          ...selectedApplicant,
          ...respData,
          status: "selected",
          current_stage: "admitted",
          stage_status: "Application Closed & Admitted",
          application_closed: true,
        };
        setSelectedApplicant(updatedApp);
        setApplications((prev) => prev.map((a) => (a.id === selectedApplicant.id ? updatedApp : a)));
        setIsCloseAdmitModalOpen(false);
        setStatusUpdateMessage("Application closed & admission confirmed! Student portal access is now unlocked.");
        setTimeout(() => setStatusUpdateMessage(""), 5000);
      } else {
        setAdmitError(res.message || "Failed to close application and confirm admission.");
      }
    } catch (err: any) {
      setAdmitError(err?.message || "Error closing application.");
    } finally {
      setIsClosingApplication(false);
    }
  };

  const advancePhase = async (location?: string) => {
    if (!selectedApplicant) return;
    const action = getNextPhaseAction(selectedApplicant.status);
    if (!action) return;

    setIsAdvancingPhase(true);
    try {
      const res = await adminApi.updateStatus(selectedApplicant.id, action.nextStatus, { directInterviewLocation: location });
      if (res.success) {
        // Capture any auto-generated meeting details from response
        const respData = res.data || {};
        let ext = {};
        if (respData.additional_remarks) {
          try {
            ext = typeof respData.additional_remarks === "string" ? JSON.parse(respData.additional_remarks) : respData.additional_remarks;
          } catch { }
        }

        const updatedApp = {
          ...selectedApplicant,
          direct_interview_location: (ext as any).direct_interview_location || selectedApplicant.direct_interview_location,
          status: action.nextStatus,
          current_stage: action.nextStage,
          stage_status: action.nextStageStatus,
          video_interview_link: (ext as any).video_interview_link || (ext as any).google_meet_link || respData.video_interview_link || selectedApplicant.video_interview_link,
          video_interview_time: (ext as any).video_interview_time || respData.video_interview_time || selectedApplicant.video_interview_time,
        };

        setInterviewLocation(null);
        setSelectedApplicant(updatedApp);
        setApplications((prev) =>
          prev.map((a) => (a.id === selectedApplicant.id ? updatedApp : a))
        );

        // Optimistically sync to localStorage for instantaneous student dashboard transition
        if (typeof window !== "undefined") {
          const keysToSync = [
            selectedApplicant.email,
            selectedApplicant.mobile_number,
            selectedApplicant.user_id,
            selectedApplicant.id,
            selectedApplicant.application_number,
          ].filter(Boolean);

          keysToSync.forEach((k) => {
            window.localStorage.setItem(`maatram_application_status_${k}`, action.nextStatus);
            window.localStorage.setItem(`maatram_application_stage_${k}`, action.nextStage);
            window.localStorage.setItem(`maatram_application_stagestatus_${k}`, action.nextStageStatus);
          });
          window.localStorage.setItem("maatram_application_status_latest", action.nextStatus);
          window.localStorage.setItem("maatram_application_stage_latest", action.nextStage);
          window.localStorage.setItem("maatram_application_stagestatus_latest", action.nextStageStatus);
        }

        setStatusUpdateMessage(
          `Application ${selectedApplicant.application_number} advanced: ${action.buttonText}!`
        );
        setTimeout(() => setStatusUpdateMessage(""), 5000);
      } else {
        alert(res.message || "Failed to advance application phase");
      }
    } catch (err: any) {
      alert("Error moving to next phase: " + (err.message || "Unknown error"));
    } finally {
      setIsAdvancingPhase(false);
    }
  };

  // Handle Reject Application
  const handleConfirmReject = async () => {
    if (!selectedApplicant) return;
    setIsRejecting(true);
    try {
      const defaultReason = rejectionReason.trim() || "Application not shortlisted based on verification criteria.";

      // Determine rejection stage across the 4 phases:
      // 1: Initial Application Review
      // 2: First Phase: Televerification
      // 3: Second Phase: Physical Verification
      // 4: Third Phase: Video Call Interview
      // 5: Fourth Phase: Direct Interview (Final Stage)
      const currentStatus = selectedApplicant.status;
      let rejectionStage = 1;
      if (
        currentStatus === "video_interview_done" ||
        currentStatus === "shortlisted" ||
        currentStatus === "direct_interview_in_progress" ||
        currentStatus === "direct_interview_done"
      ) {
        rejectionStage = 5;
      } else if (
        currentStatus === "physical_verification_done" ||
        currentStatus === "home_visit_done" ||
        currentStatus === "video_interview_in_progress"
      ) {
        rejectionStage = 4;
      } else if (
        currentStatus === "telephonic_done" ||
        currentStatus === "televerification_done" ||
        currentStatus === "physical_verification_in_progress"
      ) {
        rejectionStage = 3;
      } else if (
        currentStatus === "under_review" ||
        selectedApplicant.volunteer_suggestion ||
        (selectedApplicant.volunteer_name && selectedApplicant.volunteer_name !== "Admin Review")
      ) {
        rejectionStage = 2;
      } else {
        rejectionStage = 1;
      }

      const res = await adminApi.updateStatus(
        selectedApplicant.id,
        "rejected",
        { reason: defaultReason, email: selectedApplicant.email, name: selectedApplicant.full_name, rejectionStage }
      );
      if (res.success) {
        const updatedApp = {
          ...selectedApplicant,
          status: "rejected",
          rejectionReason: defaultReason,
          rejectionStage,
        };

        setSelectedApplicant(updatedApp);
        setApplications((prev) =>
          prev.map((a) => (a.id === selectedApplicant.id ? updatedApp : a))
        );

        // Optimistically sync rejection reason and stage to local storage for instant student dashboard reflection
        if (typeof window !== "undefined") {
          const keysToSync = [
            selectedApplicant.email,
            selectedApplicant.mobile_number,
            selectedApplicant.user_id,
            selectedApplicant.id,
            selectedApplicant.application_number,
          ].filter(Boolean);

          keysToSync.forEach((k) => {
            window.localStorage.setItem(`maatram_application_rejection_reason_${k}`, defaultReason);
            window.localStorage.setItem(`maatram_application_rejection_stage_${k}`, String(rejectionStage));
            window.localStorage.setItem(`maatram_application_status_${k}`, "rejected");
          });
          window.localStorage.setItem("maatram_application_rejection_reason_latest", defaultReason);
          window.localStorage.setItem("maatram_application_rejection_stage_latest", String(rejectionStage));
          window.localStorage.setItem("maatram_application_status_latest", "rejected");
        }

        setStatusUpdateMessage(`Application ${selectedApplicant.application_number} has been rejected.`);
        setTimeout(() => setStatusUpdateMessage(""), 5000);
        setIsRejectModalOpen(false);
      } else {
        alert(res.message || "Failed to reject application");
      }
    } catch (err: any) {
      alert("Error rejecting application: " + (err.message || "Unknown error"));
    } finally {
      setIsRejecting(false);
    }
  };

  // Build all details rows for Excel/CSV export
  const buildFullApplicantRows = () => {
    return filteredApplications.map((a) => {
      // Format siblings summary
      const siblingsSummary = Array.isArray(a.siblings) && a.siblings.length > 0
        ? a.siblings.map((s: any) => `${s.name || ""}(${s.relationship || ""}, ${s.education || ""})`).join("; ")
        : "";

      // Format subjects if any
      const TwelfthSubjectsSummary = Array.isArray(a.Twelfth_subjects) && a.Twelfth_subjects.length > 0
        ? a.Twelfth_subjects.map((sub: any) => `${sub.name || ""}: ${sub.marks || 0}`).join("; ")
        : "";

      return {
        "Application Number": a.application_number || "",
        "Full Name": a.full_name || "",
        "Priority Score": a.priority_score ?? "",
        "Recommendation": a.priority_tier || "",
        "Status": a.status || "",
        "Volunteer Suggestion": a.volunteer_suggestion || "",
        "Volunteer Name": a.volunteer_name || "",
        // A. Personal Information
        "Date of Birth": a.dob || "",
        "Gender": a.gender || "",
        "Blood Group": a.blood_group || "",
        "Mobile Number": a.mobile_number || "",
        "WhatsApp Number": a.whatsappNumber || a.alt_mobile_number || "",
        "Email ID": a.email || "",
        "Aadhaar Number": a.aadhaar_number || "",
        "Community": a.community || "",
        "Nationality": a.nationality || "Indian",

        // B. Family Information
        "Father Name": a.father_name || "",
        "Father Occupation": a.father_occupation || "",
        "Father Annual Income": a.father_income || a.fatherAnnualIncome || "",
        "Father Employment Status": a.fatherEmploymentStatus || "",
        "Mother Name": a.mother_name || "",
        "Mother Occupation": a.mother_occupation || "",
        "Mother Annual Income": a.mother_income || a.motherAnnualIncome || "",
        "Mother Employment Status": a.motherEmploymentStatus || "",
        "Total Annual Family Income": a.family_annual_income || a.annual_income || a.annualFamilyIncome || "",
        "Family Members Count": a.familyMembersCount || a.family_members_count || "",
        "Family Type": a.familyType || "Nuclear",
        "Family Situation": a.familySituation || (a.orphan ? "Orphan" : a.single_parent ? "Single Parent" : "Both Parents"),
        "Guardian Name": a.guardian_name || a.guardianName || "",
        "Guardian Occupation": a.guardian_occupation || a.guardianOccupation || "",
        "Guardian Annual Income": a.guardian_income || a.guardianAnnualIncome || "",
        "Guardian Relation": a.guardianRelation || "",

        // C. Siblings Information
        "Siblings Count": a.siblingCount || (Array.isArray(a.siblings) ? a.siblings.length : (a.siblings_count || 0)),
        "Siblings Currently Studying": a.siblingsStudyingCount || "",
        "Siblings Details": siblingsSummary,

        // D. Address Information
        "Permanent Address": a.permanentAddress || a.address || "",
        "Current Address": a.currentAddress || a.address || "",
        "Village / Town": a.villageTown || "",
        "District": a.district || "",
        "State": a.state || "Tamil Nadu",
        "Pincode": a.pincode || "",
        "Residence Type": a.residenceType || a.housing_status || "Own",
        "Monthly Rent": (a.residenceType || a.housing_status) === "Rented" ? a.rentAmount || a.rent_amount || "" : "",

        // E. Educational Information
        "10th School": a.tenth_school_name || a.tenthSchool || "",
        "10th Board": a.tenth_board || a.tenthBoard || "",
        "10th Pass Year": a.tenth_pass_year || a.tenthYear || "",
        "10th Percentage": a.tenth_percentage || a.tenthPercentage || "",
        "10th Marks Obtained": a.tenth_marks_obtained || a.tenthTotalMarks || "",
        "11th School": a.eleventh_school_name || a.eleventhSchool || "",
        "11th Board": a.eleventh_board || a.eleventhBoard || "",
        "11th Pass Year": a.eleventh_pass_year || a.eleventhYear || "",
        "11th Percentage": a.eleventh_percentage || a.eleventhPercentage || "",
        "12th School": a.Twelfth_school_name || a.TwelfthSchool || "",
        "12th Board": a.Twelfth_board || a.TwelfthBoard || "",
        "12th Group / Stream": a.Twelfth_group || a.Twelfth_stream || a.TwelfthStream || "",
        "12th Pass Year": a.Twelfth_pass_year || a.TwelfthYear || "",
        "12th Cutoff": a.twelfth_cutoff ?? a.engineering_cutoff ?? a.paramedical_cutoff ?? a.Twelfth_cutoff ?? a.TwelfthCutoff ?? "",
        "12th Total Marks": a.Twelfth_total_marks || a.TwelfthTotalMarks || "",
        "12th Max Marks": a.Twelfth_max_marks || a.TwelfthMaxMarks || "",
        "12th Percentage": a.Twelfth_percentage || a.TwelfthPercentage || "",
        "12th Subject Marks": TwelfthSubjectsSummary,
        "First Generation Graduate": a.first_graduate ? "Yes" : "No",
        "7.5% Eligibility Criteria": a.seven_point_five_eligible ? "Yes" : "No",
        "Preferred Degree": a.preferred_degree || "",
        "Preferred Course (1st)": a.preferred_branch || (Array.isArray(a.preferred_courses) ? a.preferred_courses[0] : ""),
        "Preferred Course (2nd)": a.secondBranch || (Array.isArray(a.preferred_courses) ? a.preferred_courses[1] : ""),
        "Preferred College Location": a.preferredCollegeLocation || (Array.isArray(a.preferred_districts) ? a.preferred_districts.join(", ") : ""),
        "Hostel Required": a.hostel_required || a.need_hostel ? "Yes" : "No",
        "Submission Date": a.created_at ? new Date(a.created_at).toLocaleString() : "",
      };
    });
  };

  // Export to Excel (.xlsx) with ALL details and empty Volunteer Suggestion column
  const handleExportExcel = () => {
    if (filteredApplications.length === 0) {
      alert("No applicant data to export.");
      return;
    }

    try {
      const dataRows = buildFullApplicantRows();
      const worksheet = XLSX.utils.json_to_sheet(dataRows);

      // Auto-fit column widths for clear readability
      const colWidths = Object.keys(dataRows[0] || {}).map((key) => {
        const headerLen = key.length;
        const maxValLen = Math.max(
          ...dataRows.map((row: any) => String(row[key] || "").length),
          0
        );
        return { wch: Math.min(Math.max(headerLen, maxValLen) + 3, 40) };
      });
      worksheet["!cols"] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Applicants");

      const todayStr = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `Maatram_Students_Full_Details_${todayStr}.xlsx`);
    } catch (err: any) {
      alert("Failed to export Excel: " + err.message);
    }
  };

  // Export to CSV fallback
  const handleExportCSV = () => {
    if (filteredApplications.length === 0) {
      alert("No applicant data to export.");
      return;
    }

    const dataRows = buildFullApplicantRows();
    const headers = Object.keys(dataRows[0]);
    const csvLines = [
      headers.join(","),
      ...dataRows.map((row: any) =>
        headers
          .map((h) => {
            const val = String(row[h] || "").replace(/"/g, '""');
            return `"${val}"`;
          })
          .join(",")
      ),
    ];

    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Maatram_Students_Details_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Save a volunteer suggestion directly from Dashboard
  const handleSaveVolunteerNote = async (applicantId: string) => {
    if (!volunteerNoteInput.trim() && volunteerNoteInput !== "") return;
    setIsSavingVolunteerNote(true);
    try {
      const res = await adminApi.updateVolunteerSuggestion(applicantId, volunteerNoteInput.trim());
      if (res.success) {
        // Update local state
        setApplications((prev) =>
          prev.map((app) =>
            app.id === applicantId ? { ...app, volunteer_suggestion: volunteerNoteInput.trim() } : app
          )
        );
        if (selectedApplicant && selectedApplicant.id === applicantId) {
          setSelectedApplicant((prev: any) => ({
            ...prev,
            volunteer_suggestion: volunteerNoteInput.trim(),
          }));
        }
        setEditingVolunteerId(null);
        setVolunteerNoteInput("");
      } else {
        alert(res.message || "Failed to save volunteer suggestion");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setIsSavingVolunteerNote(false);
    }
  };

  // Save physical verification report from Dashboard
  const handleSavePhysicalVolunteerNote = async (applicantId: string) => {
    setIsSavingVolunteerNote(true);
    try {
      const volName = selectedApplicant?.physical_volunteer_name || "Admin Review";
      const res = await adminApi.updateVolunteerSuggestion(
        applicantId,
        volunteerNoteInput.trim(),
        volName,
        {
          phase: "physical",
          student_description: volunteerStudentDescriptionInput.trim(),
          photos: adminPhysicalPhotos,
          front_view_home: adminPhysicalPhotos.front_view_home || "",
          inside_home: adminPhysicalPhotos.inside_home || "",
          furniture: adminPhysicalPhotos.furniture || "",
          with_student: adminPhysicalPhotos.with_student || "",
          backward: adminPhysicalPhotos.backward || "",
        }
      );
      if (res.success) {
        const returnedPhotos = res?.data?.physical_verification_photos || {
          front_view_home: res?.data?.front_view_home || adminPhysicalPhotos.front_view_home || "",
          inside_home: res?.data?.inside_home || adminPhysicalPhotos.inside_home || "",
          furniture: res?.data?.furniture || adminPhysicalPhotos.furniture || "",
          with_student: res?.data?.with_student || adminPhysicalPhotos.with_student || "",
          backward: res?.data?.backward || adminPhysicalPhotos.backward || "",
        };

        setApplications((prev) =>
          prev.map((app) =>
            app.id === applicantId
              ? {
                ...app,
                physical_volunteer_suggestion: volunteerNoteInput.trim(),
                physical_student_description: volunteerStudentDescriptionInput.trim(),
                physical_verification_photos: returnedPhotos,
                front_view_home: returnedPhotos.front_view_home || "",
                inside_home: returnedPhotos.inside_home || "",
                furniture: returnedPhotos.furniture || "",
                with_student: returnedPhotos.with_student || "",
                backward: returnedPhotos.backward || "",
              }
              : app
          )
        );
        if (selectedApplicant && selectedApplicant.id === applicantId) {
          setSelectedApplicant((prev: any) => ({
            ...prev,
            physical_volunteer_suggestion: volunteerNoteInput.trim(),
            physical_student_description: volunteerStudentDescriptionInput.trim(),
            physical_verification_photos: returnedPhotos,
            front_view_home: returnedPhotos.front_view_home || "",
            inside_home: returnedPhotos.inside_home || "",
            furniture: returnedPhotos.furniture || "",
            with_student: returnedPhotos.with_student || "",
            backward: returnedPhotos.backward || "",
          }));
        }
        setAdminPhysicalPhotos(returnedPhotos);
        setEditingVolunteerId(null);
        setVolunteerNoteInput("");
        setVolunteerStudentDescriptionInput("");
        setStatusUpdateMessage("Physical verification findings saved successfully!");
        setTimeout(() => setStatusUpdateMessage(""), 5000);
      } else {
        alert(res.message || "Failed to save physical verification remarks");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setIsSavingVolunteerNote(false);
    }
  };

  // Sync volunteer suggestions by uploading filled Excel or CSV
  const handleFileUploadSync = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsSyncing(true);
    setSyncStatusMsg("Reading and parsing volunteer file...");

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data: any[] = XLSX.utils.sheet_to_json(ws);

        if (!data || data.length === 0) {
          alert("Uploaded sheet is empty or could not be read.");
          setIsSyncing(false);
          return;
        }

        // Find suggestion and identifier columns
        const suggestionsToSync: Array<{ application_number: string; suggestion: string }> = [];

        data.forEach((row) => {
          const appNum =
            row["Application Number"] ||
            row["Application No"] ||
            row["application_number"] ||
            row["App No"];

          const suggestion =
            row["Volunteer Suggestion"] ||
            row["volunteer_suggestion"] ||
            row["Volunteer Note"] ||
            row["Volunteer Remarks"] ||
            row["Suggestion"];

          if (appNum && suggestion !== undefined && suggestion !== null && String(suggestion).trim() !== "") {
            suggestionsToSync.push({
              application_number: String(appNum).trim(),
              suggestion: String(suggestion).trim(),
            });
          }
        });

        if (suggestionsToSync.length === 0) {
          alert("No volunteer suggestions found in the sheet. Please make sure the column header is 'Volunteer Suggestion' and has notes entered.");
          setIsSyncing(false);
          return;
        }

        setSyncStatusMsg(`Syncing ${suggestionsToSync.length} volunteer notes to database...`);
        const res = await adminApi.bulkUpdateVolunteerSuggestions(suggestionsToSync);

        if (res.success) {
          alert(`Successfully synced ${res.updatedCount || suggestionsToSync.length} volunteer suggestions into Admin Dashboard!`);
          await fetchApplications();
          setIsSyncModalOpen(false);
        } else {
          alert(res.message || "Sync failed");
        }
      } catch (err: any) {
        alert("Error parsing file: " + err.message);
      } finally {
        setIsSyncing(false);
        setSyncStatusMsg("");
      }
    };
    reader.readAsBinaryString(file);
  };

  // Sync directly from a published/public Google Sheet CSV URL
  const handleGoogleSheetUrlSync = async () => {
    if (!googleSheetUrl.trim()) {
      alert("Please enter a Google Sheet URL.");
      return;
    }

    setIsSyncing(true);
    setSyncStatusMsg("Fetching live data from Google Sheets...");

    try {
      // Convert standard Google Sheet URL to CSV export URL if needed
      let csvUrl = googleSheetUrl.trim();
      if (csvUrl.includes("docs.google.com/spreadsheets/d/")) {
        const match = csvUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
        if (match && match[1]) {
          const sheetId = match[1];
          csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`;
        }
      }

      const response = await fetch(csvUrl);
      if (!response.ok) {
        throw new Error(
          "Could not fetch sheet. Please make sure the Google Sheet link sharing is set to 'Anyone with the link can view' (or File > Share > Publish to web)."
        );
      }

      const csvText = await response.text();
      const wb = XLSX.read(csvText, { type: "string" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const data: any[] = XLSX.utils.sheet_to_json(ws);

      const suggestionsToSync: Array<{ application_number: string; suggestion: string }> = [];

      data.forEach((row) => {
        const appNum =
          row["Application Number"] ||
          row["Application No"] ||
          row["application_number"] ||
          row["App No"];

        const suggestion =
          row["Volunteer Suggestion"] ||
          row["volunteer_suggestion"] ||
          row["Volunteer Note"] ||
          row["Volunteer Remarks"] ||
          row["Suggestion"];

        if (appNum && suggestion !== undefined && suggestion !== null && String(suggestion).trim() !== "") {
          suggestionsToSync.push({
            application_number: String(appNum).trim(),
            suggestion: String(suggestion).trim(),
          });
        }
      });

      if (suggestionsToSync.length === 0) {
        alert("Connected to Google Sheet, but no rows had a 'Volunteer Suggestion' entered yet.");
        setIsSyncing(false);
        return;
      }

      setSyncStatusMsg(`Syncing ${suggestionsToSync.length} notes from Google Sheet...`);
      const res = await adminApi.bulkUpdateVolunteerSuggestions(suggestionsToSync);

      if (res.success) {
        alert(`Success! Synced ${res.updatedCount || suggestionsToSync.length} volunteer suggestions from Google Sheet into dashboard.`);
        await fetchApplications();
        setIsSyncModalOpen(false);
      } else {
        alert(res.message || "Failed to update database");
      }
    } catch (err: any) {
      alert("Google Sheet Sync Error: " + err.message);
    } finally {
      setIsSyncing(false);
      setSyncStatusMsg("");
    }
  };

  // Print Application
  const handlePrint = () => {
    window.print();
  };

  const handlePrintApplicantRow = (app: any) => {
    handleSelectApplicant(app);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  // Sign out
  // Status Badge Helper
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "submitted":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <CheckCircleIcon className="w-3.5 h-3.5" />
            Submitted
          </span>
        );
      case "draft":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-black/5 text-black border border-black/15">
            <ClockIcon className="w-3.5 h-3.5 text-black/65" />
            Draft
          </span>
        );
      case "under_review":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <ClockIcon className="w-3.5 h-3.5 text-black" />
            Phase 1: Televerification
          </span>
        );
      case "telephonic_done":
      case "televerification_done":
      case "physical_verification_in_progress":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <ClockIcon className="w-3.5 h-3.5 text-black" />
            Phase 2: Physical Verification
          </span>
        );
      case "physical_verification_done":
      case "home_visit_done":
        return {
          nextStatus: "orientation_scheduled",
          buttonText: "Schedule Online Orientation",
          icon: CalendarDaysIcon,
          badgeText: "Phase 2: Physical Verification Cleared",
          nextStage: "Online Orientation",
          nextStageStatus: "Orientation Scheduled",
        };
      case "orientation_scheduled":
        return {
          nextStatus: "video_interview_in_progress",
          buttonText: "Move to Phase 3 (Video Call Interview)",
          icon: VideoCameraIcon,
          badgeText: "Online Orientation Scheduled",
          nextStage: "Phase 3: Video Call Interview",
          nextStageStatus: "Ready for Panel Assignment",
        };
      case "video_interview_in_progress":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <ClockIcon className="w-3.5 h-3.5 text-black" />
            Phase 3: Video Call Interview
          </span>
        );
      case "video_interview_done":
      case "shortlisted":
      case "direct_interview_in_progress":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <ClockIcon className="w-3.5 h-3.5 text-black" />
            Phase 4: Direct Interview (Final)
          </span>
        );
      case "direct_interview_done":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <CheckCircleIcon className="w-3.5 h-3.5 text-black" />
            Phase 4 Cleared
          </span>
        );
      case "selected":

        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <CheckCircleIcon className="w-3.5 h-3.5 text-black" />
            Selected & Awarded
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/15 text-black border border-brand/60">
            <XMarkIcon className="w-3.5 h-3.5 text-black/65" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-black/5 text-black border border-black/15">
            {status}
          </span>
        );
    }
  };

  // Calculate volunteer statistics
  const volunteerStats = useMemo(() => {
    let reviewed = 0;
    applications.forEach((a) => {
      if (a.volunteer_suggestion && String(a.volunteer_suggestion).trim() !== "") {
        reviewed++;
      }
    });
    return {
      reviewed,
      pending: Math.max(applications.length - reviewed, 0),
    };
  }, [applications]);

  return (
    <div className="min-h-screen bg-white text-black font-primary flex print:block print:min-h-0">
      {/* 1. Dedicated Admin Sidebar Component */}
      <AdminSidebar
        activeTab="applications"
        onTabChange={(tab) => {
          setActiveTab(tab);
          handleCloseApplicant();
        }}
        reviewedCount={volunteerStats.reviewed}
        pendingCount={volunteerStats.pending}
        onSignOutClick={() => setIsSignOutModalOpen(true)}
      />

      {/* 2. Main Body Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white print:block">
        {/* Main Content Area */}
        <main className="w-full px-4 sm:px-6 lg:px-10 py-8 space-y-6 flex-1 print:p-0 print:py-0">
          {isRestoringApplicant && !selectedApplicant ? (
            <PageLoader />
          ) : selectedApplicant ? (
            /* ================= FULL PAGE APPLICATION DOCUMENT VIEW ================= */
            <div className="w-full space-y-6 animate-in fade-in duration-200">
              {/* Status Update Banner */}
              {statusUpdateMessage && (
                <div className="p-4 bg-brand/15 border border-brand/60 rounded-lg flex items-center justify-between animate-in fade-in print:hidden">
                  <div className="flex items-center gap-2.5 text-black text-xs font-bold">
                    <CheckCircleIcon className="w-5 h-5 text-black shrink-0" />
                    <span>{statusUpdateMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatusUpdateMessage("")}
                    className="text-black hover:text-black text-xs font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Official Trust Application Sheet */}
              <div id="printable-application-sheet" className="bg-white border border-black/15 rounded-xl p-6 sm:p-10 space-y-7">
                {/* Trust Letterhead Header */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b-2 border-black gap-4">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={handleCloseApplicant}
                      className="p-2 -ml-2 text-black/65 hover:text-black rounded-md hover:bg-black/5 transition cursor-pointer shrink-0 print:hidden"
                      title="Back to Applicants List"
                    >
                      <ArrowLeftIcon className="w-5 h-5" />
                    </button>
                    <Image
                      src="/assets/images/logo.png"
                      alt="Maatram Foundation"
                      width={160}
                      height={80}
                      priority
                      className="h-12 w-auto object-contain"
                    />
                    <div>
                      <h3 className="font-heading font-bold text-base sm:text-lg text-black uppercase tracking-wider">
                        Maatram Educational & Charitable Trust
                      </h3>
                      <p className="text-xs text-black font-medium">
                        Higher Education 100% Free Sponsorship Program (Academic Year 2025 - 2026)
                      </p>
                      <p className="text-[11px] text-black/65">
                        Zero Donation • Zero Tuition Fee • Free Higher Education
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2.5">
                    {selectedApplicant.status === "rejected" && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand/15 border border-brand/60 text-black text-xs font-bold rounded-md">
                        <XCircleIcon className="w-4 h-4 text-black" />
                        <span>Application Rejected</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-black/5 border border-black/15 rounded-md text-xs font-bold text-black transition cursor-pointer print:hidden"
                      title="Print official application form"
                    >
                      <PrinterIcon className="w-4 h-4 text-black/65" />
                      <span>Print Form</span>
                    </button>
                  </div>
                </div>

                {/* PRINT-ONLY DOCUMENT SUMMARY & VOLUNTEER SUGGESTIONS */}
                <div className="hidden print:block space-y-4">
                  <div className="rounded-lg border border-black/25 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-black/60">Application No.</span>
                      <span className="font-mono font-bold text-black">{selectedApplicant.application_number || "—"}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-black/60">Applicant Name</span>
                      <span className="font-bold text-black">{selectedApplicant.full_name || "—"}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-black/60">Current Status</span>
                      <span className="font-bold text-black uppercase">{String(selectedApplicant.status || "submitted").replace(/_/g, " ")}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-black/60">12th Cutoff / District</span>
                      <span className="font-bold text-black">{selectedApplicant.Twelfth_cutoff || "—"} • {selectedApplicant.district || "—"}</span>
                    </div>
                  </div>

                  {(selectedApplicant.tele_volunteer_suggestion ||
                    selectedApplicant.volunteer_suggestion ||
                    selectedApplicant.physical_volunteer_suggestion ||
                    selectedApplicant.panel_subadmin_suggestion ||
                    selectedApplicant.panel_alumni_1_suggestion ||
                    selectedApplicant.panel_alumni_2_suggestion ||
                    selectedApplicant.video_volunteer_suggestion ||
                    selectedApplicant.admitted_college) && (
                      <section className="space-y-3 rounded-lg border border-black/25 p-4">
                        <h3 className="font-heading text-sm font-bold uppercase tracking-wider border-b border-black/20 pb-2">
                          Volunteer Suggestions &amp; Selection Verification Report
                        </h3>

                        {(selectedApplicant.tele_volunteer_suggestion || selectedApplicant.volunteer_suggestion) && (
                          <div className="rounded border border-black/15 p-3 text-xs space-y-1">
                            <div className="font-bold uppercase text-[11px] text-black">
                              Phase 1 — Televerification ({selectedApplicant.tele_volunteer_name || selectedApplicant.volunteer_name || "Volunteer"})
                            </div>
                            <p className="text-black whitespace-pre-wrap">
                              {selectedApplicant.tele_volunteer_suggestion || selectedApplicant.volunteer_suggestion}
                            </p>
                          </div>
                        )}

                        {selectedApplicant.physical_volunteer_suggestion && (
                          <div className="rounded border border-black/15 p-3 text-xs space-y-1">
                            <div className="font-bold uppercase text-[11px] text-black">
                              Phase 2 — Physical Verification ({selectedApplicant.physical_volunteer_name || "Volunteer"})
                            </div>
                            <p className="text-black whitespace-pre-wrap">{selectedApplicant.physical_volunteer_suggestion}</p>
                            {selectedApplicant.physical_student_description && (
                              <p className="text-black/80 pt-1">
                                <strong>Home / Student Notes:</strong> {selectedApplicant.physical_student_description}
                              </p>
                            )}
                          </div>
                        )}

                        {(selectedApplicant.panel_subadmin_suggestion ||
                          selectedApplicant.panel_alumni_1_suggestion ||
                          selectedApplicant.panel_alumni_2_suggestion ||
                          selectedApplicant.video_volunteer_suggestion) && (
                            <div className="rounded border border-black/15 p-3 text-xs space-y-1.5">
                              <div className="font-bold uppercase text-[11px] text-black">
                                Phase 3 — Video Call Interview Panel Suggestions
                              </div>
                              {selectedApplicant.panel_subadmin_suggestion && (
                                <p><strong>Sub-Admin ({selectedApplicant.panel_subadmin_name || "Sub-Admin"}):</strong> {selectedApplicant.panel_subadmin_suggestion}</p>
                              )}
                              {selectedApplicant.panel_alumni_1_suggestion && (
                                <p><strong>Alumni 1 ({selectedApplicant.panel_alumni_1_name || "Alumni 1"}):</strong> {selectedApplicant.panel_alumni_1_suggestion}</p>
                              )}
                              {selectedApplicant.panel_alumni_2_suggestion && (
                                <p><strong>Alumni 2 ({selectedApplicant.panel_alumni_2_name || "Alumni 2"}):</strong> {selectedApplicant.panel_alumni_2_suggestion}</p>
                              )}
                              {!selectedApplicant.panel_subadmin_suggestion &&
                                !selectedApplicant.panel_alumni_1_suggestion &&
                                !selectedApplicant.panel_alumni_2_suggestion &&
                                selectedApplicant.video_volunteer_suggestion && (
                                  <p className="whitespace-pre-wrap">{selectedApplicant.video_volunteer_suggestion}</p>
                                )}
                            </div>
                          )}

                        {(selectedApplicant.direct_interview_location || selectedApplicant.admitted_college) && (
                          <div className="rounded border border-black/15 p-3 text-xs space-y-1">
                            <div className="font-bold uppercase text-[11px] text-black">
                              Phase 4 — Direct Interview &amp; Final Admission
                            </div>
                            {selectedApplicant.direct_interview_location && (
                              <p><strong>Interview Location:</strong> {selectedApplicant.direct_interview_location}</p>
                            )}
                            {selectedApplicant.admitted_college && (
                              <p>
                                <strong>Admitted College:</strong> {selectedApplicant.admitted_college} — {selectedApplicant.admitted_department} ({selectedApplicant.admitted_location}
                                {selectedApplicant.admitted_year ? `, ${selectedApplicant.admitted_year}` : ""})
                              </p>
                            )}
                            {selectedApplicant.admission_closing_remarks && (
                              <p><strong>Closing Remarks:</strong> {selectedApplicant.admission_closing_remarks}</p>
                            )}
                          </div>
                        )}
                      </section>
                    )}
                </div>

                {/* 4-PHASE SELECTION & VERIFICATION PIPELINE */}
                <div className="print:hidden">
                  {(() => {
                    // Rule: Once admin rejects the application, NO verification box, NO suggestion, NO reassign volunteer option.
                    // Only student details alone show.
                    if (selectedApplicant.status === "rejected") {
                      return null;
                    }

                    const isFinalSelected =
                      selectedApplicant.status === "selected";

                    if (isFinalSelected) {
                      return (
                        <div className="p-5 rounded-lg border bg-brand/10 border-brand/60">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-md bg-black text-white flex items-center justify-center">
                                <CheckBadgeIcon className="w-6 h-6 stroke-[2]" />
                              </div>
                              <div>
                                <h4 className="font-heading font-bold text-sm text-black uppercase tracking-wider">
                                  Admission Confirmed &amp; Application Closed
                                </h4>
                                <p className="text-xs text-black/90 mt-0.5">
                                  Candidate has cleared all 4 verification phases and is unlocked for the Student &amp; Alumni Portal.
                                </p>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-brand/15 text-black border border-brand/60 text-xs font-bold rounded-md">
                              <CheckCircleIcon className="w-4 h-4 text-black" />
                              Application Closed
                            </span>
                          </div>
                          {(selectedApplicant.admitted_college || selectedApplicant.admitted_department || selectedApplicant.admitted_location || selectedApplicant.admission_document_url) && (
                            <div className="mt-4 pt-4 border-t border-black/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                              {selectedApplicant.admitted_college && (
                                <div className="bg-black/5 rounded-md p-2.5">
                                  <span className="block text-[10px] font-bold uppercase tracking-wider text-black/60">College</span>
                                  <span className="font-semibold text-black">{selectedApplicant.admitted_college}</span>
                                </div>
                              )}
                              {selectedApplicant.admitted_department && (
                                <div className="bg-black/5 rounded-md p-2.5">
                                  <span className="block text-[10px] font-bold uppercase tracking-wider text-black/60">Department</span>
                                  <span className="font-semibold text-black">{selectedApplicant.admitted_department}</span>
                                </div>
                              )}
                              {selectedApplicant.admitted_location && (
                                <div className="bg-black/5 rounded-md p-2.5">
                                  <span className="block text-[10px] font-bold uppercase tracking-wider text-black/60">Location &amp; Year</span>
                                  <span className="font-semibold text-black">
                                    {selectedApplicant.admitted_location}{selectedApplicant.admitted_year ? ` • ${selectedApplicant.admitted_year}` : ""}
                                  </span>
                                </div>
                              )}
                              {selectedApplicant.admission_document_url && (
                                <div className="bg-black/5 rounded-md p-2.5 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="block text-[10px] font-bold uppercase tracking-wider text-black/60">Admission Document</span>
                                    <span className="block font-semibold text-black truncate max-w-[180px]" title={selectedApplicant.admission_document_name || selectedApplicant.admission_document_key || "Admission Document"}>
                                      {selectedApplicant.admission_document_name || selectedApplicant.admission_document_key?.split("/").pop() || selectedApplicant.admission_document_url?.split("/").pop() || "Admission Document"}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewImage({ url: selectedApplicant.admission_document_url, title: "Admission / Allotment Document" })}
                                    className="px-2.5 py-1.5 bg-black text-white text-[11px] font-bold rounded cursor-pointer hover:bg-black/85"
                                  >
                                    View
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    }

                    const currentAction = getNextPhaseAction(selectedApplicant.status);

                    // ================= PHASE 2: PHYSICAL VERIFICATION =================
                    if (
                      selectedApplicant.status === "telephonic_done" ||
                      selectedApplicant.status === "televerification_done" ||
                      selectedApplicant.status === "physical_verification_in_progress"
                    ) {
                      const hasPhysicalVolunteer = Boolean(
                        selectedApplicant.physical_volunteer_name &&
                        selectedApplicant.physical_volunteer_name.trim() !== ""
                      );
                      const getPhysicalPhoto = (slotKey: string): string => {
                        const photosObj =
                          selectedApplicant.physical_verification_photos ||
                          selectedApplicant.photos ||
                          {};
                        const camelKey = slotKey.replace(/_([a-z])/g, (_, g) => g.toUpperCase());

                        return (
                          photosObj[slotKey] ||
                          selectedApplicant[slotKey] ||
                          photosObj[camelKey] ||
                          selectedApplicant[camelKey] ||
                          ""
                        );
                      };

                      const physicalPhotos: Record<string, string> = {
                        front_view_home: getPhysicalPhoto("front_view_home"),
                        inside_home: getPhysicalPhoto("inside_home"),
                        furniture: getPhysicalPhoto("furniture"),
                        with_student: getPhysicalPhoto("with_student"),
                        backward: getPhysicalPhoto("backward"),
                      };

                      const hasPhysicalSuggestion = Boolean(
                        selectedApplicant.physical_volunteer_suggestion?.trim() &&
                        selectedApplicant.physical_student_description?.trim() &&
                        PHYSICAL_PHOTO_SLOTS.every(({ key }) => physicalPhotos[key])
                      );

                      return (
                        <div className="p-6 rounded-xl border bg-brand/10 border-brand/60 space-y-5">
                          {/* Header Banner */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand/60">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-heading font-bold text-sm text-black uppercase tracking-wider flex items-center gap-2">
                                  <HomeModernIcon className="w-5 h-5 text-black" />
                                  <span>Second Phase: Physical Verification</span>
                                </h4>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-brand/15 border border-brand/60 text-black text-xs font-bold rounded-lg">
                                  <span className="w-2 h-2 rounded-full bg-black animate-pulse" />
                                  {hasPhysicalVolunteer
                                    ? hasPhysicalSuggestion
                                      ? "Report Submitted"
                                      : "Phase 2 In Progress"
                                    : "Waiting for Volunteer Assignment"}
                                </span>
                              </div>
                              <p className="text-xs text-black mt-1">
                                Phase 1 Televerification completed. Field / in-person verification of applicant residence, economic status, and living conditions.
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              {hasPhysicalVolunteer ? (
                                <button
                                  type="button"
                                  onClick={() => openVolunteerAssignment("physical")}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-brand/15 text-black text-xs font-bold rounded-md border border-brand/60 transition cursor-pointer"
                                  title="Change or reassign physical verification volunteer"
                                >
                                  <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                                  <span>Reassign Physical Volunteer</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openVolunteerAssignment("physical")}
                                  className="inline-flex items-center gap-2 px-4 py-2 bg-brand hover:brightness-95 text-black text-xs font-heading font-bold uppercase tracking-wider rounded-md transition cursor-pointer"
                                >
                                  <UserPlusIcon className="w-4 h-4 text-black stroke-[2.5]" />
                                  <span>Assign Volunteer for Physical Verification</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* SECTION A: Phase 1 Televerification Report (Completed) */}
                          <div className="bg-white p-4.5 rounded-lg border border-brand/60 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-black" />
                                Phase 1: Televerification Report (Completed)
                              </span>
                              <span className="text-[11px] text-black/65">
                                Verified by:{" "}
                                <strong className="text-black font-bold">
                                  {selectedApplicant.tele_volunteer_name || selectedApplicant.volunteer_name || "Admin Review"}
                                </strong>
                                {selectedApplicant.tele_volunteer_role ? ` (${selectedApplicant.tele_volunteer_role})` : ""}
                              </span>
                            </div>

                            <div className="p-3 bg-brand/15 border border-brand/60 rounded-md">
                              <p className="text-xs font-bold text-black leading-relaxed italic">
                                &quot;{selectedApplicant.tele_volunteer_suggestion || selectedApplicant.volunteer_suggestion || "Telephonic screening cleared. Recommended for physical verification."}&quot;
                              </p>
                            </div>

                            {(selectedApplicant.tele_volunteer_affiliation || selectedApplicant.tele_volunteer_email || selectedApplicant.tele_volunteer_phone) && (
                              <div className="text-[11px] text-black/65 flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                                {selectedApplicant.tele_volunteer_affiliation && (
                                  <span>Affiliation: <strong className="text-black">{selectedApplicant.tele_volunteer_affiliation}</strong></span>
                                )}
                                {selectedApplicant.tele_volunteer_email && (
                                  <span>Email: <strong className="text-black">{selectedApplicant.tele_volunteer_email}</strong></span>
                                )}
                                {selectedApplicant.tele_volunteer_phone && (
                                  <span>Contact: <strong className="text-black">{selectedApplicant.tele_volunteer_phone}</strong></span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* SECTION B: Phase 2 Physical Verification Status & Actions */}
                          {hasPhysicalVolunteer ? (
                            <div className="bg-white p-5 rounded-lg border border-brand/60 space-y-5">
                              {/* Volunteer info strip */}
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand/15 border border-brand/60 text-black text-xs font-bold rounded-md">
                                    <UserIcon className="w-3.5 h-3.5 text-black" />
                                    Assigned Physical Volunteer: {selectedApplicant.physical_volunteer_name}
                                  </span>
                                  {selectedApplicant.physical_volunteer_role && (
                                    <span className="text-[11px] text-black/65 font-medium">
                                      • {selectedApplicant.physical_volunteer_role} {selectedApplicant.physical_volunteer_affiliation ? `(${selectedApplicant.physical_volunteer_affiliation})` : ""}
                                    </span>
                                  )}
                                </div>

                                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${hasPhysicalSuggestion
                                  ? "bg-brand/15 text-black border-brand/60"
                                  : "bg-brand/15 text-black border-brand/60"
                                  }`}>
                                  {hasPhysicalSuggestion ? <> <CheckIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> Physical Findings Submitted</> : "Waiting for Volunteer Suggestion"}
                                </span>
                              </div>

                              {/* Editing / Recording mode */}
                              {editingVolunteerId === `physical_${selectedApplicant.id}` ? (
                                <div className="space-y-4 bg-brand/15 p-5 rounded-lg border border-brand/60">
                                  <div className="flex items-center justify-between">
                                    <span className="font-heading font-bold text-xs text-black uppercase tracking-wider">
                                      Record / Edit Physical Verification Report
                                    </span>
                                    <span className="text-[10px] text-black/65 font-medium">
                                      Capture 5 home visit photos, student description & final suggestion
                                    </span>
                                  </div>

                                  {/* 1. Photos */}
                                  <div>
                                    <label className="block text-xs font-bold text-black mb-2">
                                      1. Five Mandatory Home Visit Photos
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                      {PHYSICAL_PHOTO_SLOTS.map((slot, idx) => {
                                        const photoUrl = getPhysicalPhotoUrl(adminPhysicalPhotos[slot.key]);
                                        return (
                                          <div
                                            key={slot.key}
                                            className="bg-white p-2.5 rounded-md border border-black/15 flex flex-col justify-between"
                                          >
                                            <div className="flex items-center justify-between mb-1.5">
                                              <span className="font-heading font-bold text-[11px] text-black line-clamp-1">
                                                {idx + 1}. {slot.title}
                                              </span>
                                              {photoUrl ? (
                                                <span className="px-1.5 py-0.5 bg-brand/15 text-black text-[10px] font-bold rounded">
                                                  <CheckIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> Added
                                                </span>
                                              ) : (
                                                <span className="px-1.5 py-0.5 bg-brand/15 text-black text-[10px] font-bold rounded">
                                                  Required
                                                </span>
                                              )}
                                            </div>

                                            {photoUrl ? (
                                              <div className="relative group rounded-lg overflow-hidden border border-black/15 aspect-[4/3] bg-black">
                                                <img
                                                  src={photoUrl}
                                                  alt={slot.title}
                                                  className="w-full h-full object-cover"
                                                />
                                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => setPreviewImage({ url: photoUrl, title: slot.title })}
                                                    className="p-1.5 bg-white text-black rounded-lg hover:bg-black/5 transition cursor-pointer"
                                                    title="View Full Size"
                                                  >
                                                    <EyeIcon className="w-4 h-4" />
                                                  </button>
                                                  <label
                                                    className="p-1.5 bg-white text-black rounded-lg hover:bg-black/5 transition cursor-pointer"
                                                    title="Replace Photo"
                                                  >
                                                    <ArrowUpTrayIcon className="w-4 h-4" />
                                                    <input
                                                      type="file"
                                                      accept="image/*"
                                                      className="hidden"
                                                      onChange={(e) => handleAdminPhotoUpload(slot.key, e)}
                                                    />
                                                  </label>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleAdminRemovePhoto(slot.key)}
                                                    className="p-1.5 bg-black text-white rounded-lg hover:bg-black transition cursor-pointer"
                                                    title="Delete Photo"
                                                  >
                                                    <TrashIcon className="w-4 h-4" />
                                                  </button>
                                                </div>
                                              </div>
                                            ) : (
                                              <label className="border-2 border-dashed border-black/15 hover:border-brand bg-black/5 hover:bg-brand/15 rounded-lg aspect-[4/3] flex flex-col items-center justify-center gap-1 cursor-pointer transition p-2 text-center">
                                                <CameraIcon className="w-5 h-5 text-black/65" />
                                                <span className="text-[10px] font-bold text-black">Upload Photo</span>
                                                <input
                                                  type="file"
                                                  accept="image/*"
                                                  className="hidden"
                                                  onChange={(e) => handleAdminPhotoUpload(slot.key, e)}
                                                />
                                              </label>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* 2. Student description */}
                                  <div className="space-y-1.5">
                                    <label className="block text-xs font-bold text-black">
                                      2. Description about the Student
                                    </label>
                                    <textarea
                                      value={volunteerStudentDescriptionInput}
                                      onChange={(e) => setVolunteerStudentDescriptionInput(e.target.value)}
                                      placeholder="Enter description about student's family, living conditions, environment observed during home visit..."
                                      rows={3}
                                      className="w-full text-xs p-3 bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand text-black font-medium"
                                    />
                                  </div>

                                  {/* 3. Final suggestion */}
                                  <div className="space-y-1.5">
                                    <label className="block text-xs font-bold text-black">
                                      3. Final Suggestion
                                    </label>
                                    <textarea
                                      value={volunteerNoteInput}
                                      onChange={(e) => setVolunteerNoteInput(e.target.value)}
                                      placeholder="Enter final recommendation (e.g. Recommended for admission due to genuine financial distress and verified academic drive)..."
                                      rows={2}
                                      className="w-full text-xs p-3 bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand text-black font-medium"
                                    />
                                  </div>

                                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-brand/60">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingVolunteerId(null);
                                        setVolunteerNoteInput("");
                                        setVolunteerStudentDescriptionInput("");
                                      }}
                                      className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSavingVolunteerNote || PHYSICAL_PHOTO_SLOTS.some(({ key }) => !adminPhysicalPhotos[key]) || !volunteerStudentDescriptionInput.trim() || !volunteerNoteInput.trim()}
                                      onClick={() => handleSavePhysicalVolunteerNote(selectedApplicant.id)}
                                      className="px-5 py-2 text-xs font-heading font-bold text-white bg-black hover:bg-black rounded-md transition cursor-pointer"
                                    >
                                      {isSavingVolunteerNote ? "Saving..." : "Save Physical Report"}
                                    </button>
                                  </div>
                                </div>
                              ) : !hasPhysicalSuggestion ? (
                                /* Case 1: Waiting for volunteer report */
                                <div className="bg-brand/15 p-5 rounded-lg border border-brand/60 space-y-4">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="text-xs font-heading font-bold uppercase tracking-wider text-black flex items-center gap-2">
                                      <ClockIcon className="w-4 h-4 text-black animate-spin" />
                                      Physical Verification Status: Waiting for Volunteer Suggestion
                                    </span>
                                    <span className="text-[11px] text-black">
                                      Assigned Volunteer: <strong className="text-black font-bold">{selectedApplicant.physical_volunteer_name}</strong>
                                    </span>
                                  </div>

                                  <p className="text-xs text-black leading-relaxed font-medium">
                                    Waiting for volunteer suggestion. Assigned volunteer <strong>{selectedApplicant.physical_volunteer_name}</strong> is conducting in-person/home verification. Once the 5 pictures, student description, and final suggestion are submitted, the decision options to Move to Next Phase or Reject will appear here.
                                  </p>

                                  <div className="pt-3 border-t border-brand/60 flex flex-wrap items-center justify-end gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingVolunteerId(`physical_${selectedApplicant.id}`);
                                        setVolunteerNoteInput(selectedApplicant.physical_volunteer_suggestion || "");
                                        setVolunteerStudentDescriptionInput(selectedApplicant.physical_student_description || selectedApplicant.student_description || "");
                                        setAdminPhysicalPhotos(physicalPhotos);
                                      }}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-brand/15 text-black border border-brand/60 rounded-md text-xs font-heading font-bold transition cursor-pointer"
                                    >
                                      <PencilSquareIcon className="w-3.5 h-3.5 text-black" />
                                      <span>Record Suggestion</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => openVolunteerAssignment("physical")}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-black/5 text-black border border-black/15 rounded-md text-xs font-heading font-bold transition cursor-pointer"
                                    >
                                      <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                                      <span>Reassign Volunteer</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setIsRejectModalOpen(true)}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-brand/15 text-black border border-brand/60 rounded-md text-xs font-heading font-bold transition cursor-pointer"
                                    >
                                      <XCircleIcon className="w-3.5 h-3.5 text-black/65" />
                                      <span>Reject</span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                /* Case 2: Volunteer Report Submitted */
                                <div className="space-y-4">
                                  {/* 1. Photos Gallery */}
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-heading font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                                        <PhotoIcon className="w-4 h-4 text-black" />
                                        Five Mandatory Home Visit Photos
                                      </span>
                                      <span className="text-[10px] text-black/65 font-medium">
                                        Click any photo to view full size
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                                      {PHYSICAL_PHOTO_SLOTS.map((slot, idx) => {
                                        const photoUrl = getPhysicalPhotoUrl(physicalPhotos[slot.key]);
                                        return (
                                          <div
                                            key={slot.key}
                                            className="bg-black/5 p-2 rounded-md border border-black/15 flex flex-col justify-between"
                                          >
                                            <div className="flex items-center justify-between mb-1.5">
                                              <span className="font-heading font-bold text-[10px] text-black line-clamp-1">
                                                {idx + 1}. {slot.title}
                                              </span>
                                              {photoUrl ? (
                                                <span className="px-1 py-0.5 bg-brand/15 text-black text-[10px] font-bold rounded">
                                                  <CheckIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> Added
                                                </span>
                                              ) : (
                                                <span className="px-1 py-0.5 bg-black/10 text-black text-[10px] font-bold rounded">
                                                  Pending
                                                </span>
                                              )}
                                            </div>

                                            {photoUrl ? (
                                              <button
                                                type="button"
                                                onClick={() => setPreviewImage({ url: photoUrl, title: slot.title })}
                                                className="relative group rounded-lg overflow-hidden border border-black/15 aspect-[4/3] bg-black cursor-pointer block w-full text-left"
                                              >
                                                <img
                                                  src={photoUrl}
                                                  alt={slot.title}
                                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                                                />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                                  <span className="px-2 py-1 bg-white/90 text-black text-[10px] font-bold rounded-md flex items-center gap-1">
                                                    <EyeIcon className="w-3 h-3" /> View
                                                  </span>
                                                </div>
                                              </button>
                                            ) : (
                                              <div className="rounded-lg border border-dashed border-black/15 bg-white aspect-[4/3] flex flex-col items-center justify-center text-black/65 gap-1">
                                                <CameraIcon className="w-5 h-5 text-black/65" />
                                                <span className="text-[10px] font-medium">Not Captured</span>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* 2. Student Description */}
                                  <div className="space-y-1 bg-black/5 p-4 rounded-md border border-black/15">
                                    <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-black block">
                                      Description about the Student:
                                    </span>
                                    <p className="text-xs font-medium text-black leading-relaxed">
                                      {selectedApplicant.physical_student_description ||
                                        selectedApplicant.student_description ||
                                        "Student description recorded during field visit."}
                                    </p>
                                  </div>

                                  {/* 3. Final Suggestion */}
                                  <div className="space-y-1 bg-brand/15 p-4 rounded-md border border-brand/60">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-black block">
                                        Final Suggestion:
                                      </span>
                                      <span className="text-[10px] text-black font-bold">
                                        — {selectedApplicant.physical_volunteer_name || "Volunteer"}
                                      </span>
                                    </div>
                                    <p className="text-xs font-bold text-black leading-relaxed italic">
                                      &quot;{selectedApplicant.physical_volunteer_suggestion || "Recommended for next stage."}&quot;
                                    </p>
                                  </div>

                                  {/* Phase 2 Decision Bar */}
                                  <div className="pt-3 border-t border-brand/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingVolunteerId(`physical_${selectedApplicant.id}`);
                                          setVolunteerNoteInput(selectedApplicant.physical_volunteer_suggestion || "");
                                          setVolunteerStudentDescriptionInput(selectedApplicant.physical_student_description || selectedApplicant.student_description || "");
                                          setAdminPhysicalPhotos(physicalPhotos);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-black/5 text-black border border-black/15 rounded-lg text-xs font-bold transition cursor-pointer"
                                      >
                                        <PencilSquareIcon className="w-3.5 h-3.5 text-black" />
                                        <span>Edit Report</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => openVolunteerAssignment("physical")}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-black/5 text-black border border-black/15 rounded-lg text-xs font-bold transition cursor-pointer"
                                      >
                                        <UserPlusIcon className="w-3.5 h-3.5 text-black/65" />
                                        <span>Reassign Volunteer</span>
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto justify-end">
                                      <button
                                        type="button"
                                        disabled={isAdvancingPhase || selectedApplicant.status === "rejected"}
                                        onClick={handleMoveNextPhase}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                        title="Approve physical verification and move to Phase 3 (Video Call Interview)"
                                      >
                                        {isAdvancingPhase ? (
                                          <>
                                            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Advancing...</span>
                                          </>
                                        ) : (
                                          <>
                                            <VideoCameraIcon className="w-4 h-4 text-white stroke-[2.5]" />
                                            <span>Move to Phase 3 (Video Call Interview)</span>
                                            <ArrowRightIcon className="w-3.5 h-3.5" />
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => setIsRejectModalOpen(true)}
                                        disabled={selectedApplicant.status === "rejected"}
                                        className="inline-flex items-center gap-2 px-4 py-2.5 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                        title="Reject application based on physical verification"
                                      >
                                        <XCircleIcon className="w-4 h-4 text-black/65" />
                                        <span>Reject</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                            /* No physical volunteer assigned yet */
                            <div className="bg-white p-5 rounded-lg border border-brand/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div>
                                <span className="text-xs font-bold text-black block mb-0.5">
                                  Action Required: Assign Volunteer for Physical Verification
                                </span>
                                <p className="text-xs text-black">
                                  Select a verified volunteer located near <strong>{selectedApplicant.district || "student residence"}</strong> to conduct physical field / home verification.
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openVolunteerAssignment("physical")}
                                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand hover:brightness-95 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md transition cursor-pointer"
                                >
                                  <UserPlusIcon className="w-4 h-4 text-black stroke-[2.5]" />
                                  <span>Assign Volunteer</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setIsRejectModalOpen(true)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-brand/15 text-black border border-brand/60 rounded-md font-heading font-bold text-xs uppercase tracking-wider transition cursor-pointer"
                                >
                                  <XCircleIcon className="w-4 h-4 text-black/65" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    // ================= PHASE 3 OR PHASE 4 BANNER =================
                    if (
                      selectedApplicant.status === "physical_verification_done" ||
                      selectedApplicant.status === "home_visit_done" ||
                      selectedApplicant.status === "orientation_scheduled" ||
                      selectedApplicant.status === "video_interview_in_progress" ||
                      selectedApplicant.status === "video_interview_done" ||
                      selectedApplicant.status === "shortlisted" ||
                      selectedApplicant.status === "direct_interview_in_progress" ||
                      selectedApplicant.status === "direct_interview_done"
                    ) {
                      let phaseTitle = "Third Phase: Video Call Interview";
                      let phaseDesc = "Phase 2 Physical Verification cleared. Virtual advisory committee interaction in progress.";
                      let phaseBadge = "Phase 3 Active";

                      if (selectedApplicant.status === "orientation_scheduled") {
                        phaseTitle = "Pre-Phase 3: Online Orientation Session";
                        phaseDesc = "Both Admin and Student join the Orientation link during the scheduled window. Automatically advances to Phase 3 once the end time completes.";
                        phaseBadge = "Orientation Scheduled";
                      } else if (selectedApplicant.status === "physical_verification_done" || selectedApplicant.status === "home_visit_done") {
                        phaseTitle = "Phase 2 Cleared: Ready for Online Orientation";
                        phaseDesc = "Schedule the Online Orientation meeting link and timing before moving to Phase 3 Panelist Assignment.";
                        phaseBadge = "Ready for Orientation";
                      } else if (
                        selectedApplicant.status === "video_interview_done" ||
                        selectedApplicant.status === "shortlisted" ||
                        selectedApplicant.status === "direct_interview_in_progress" ||
                        selectedApplicant.status === "direct_interview_done"
                      ) {
                        phaseTitle = "Fourth Phase: Direct Interview (Final Stage)";
                        phaseDesc = "Phase 3 Video Call cleared. Direct in-person panel interview with senior trustees.";
                        phaseBadge = "Phase 4 (Final Stage) Active";
                      }

                      return (
                        <div className="p-5 rounded-lg border bg-brand/10 border-brand/60 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-heading font-bold text-sm text-black uppercase tracking-wider">
                                  {phaseTitle}
                                </h4>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-brand/15 border border-brand/60 text-black text-xs font-bold rounded-lg">
                                  <span className="w-2 h-2 rounded-full bg-black animate-pulse" />
                                  {phaseBadge}
                                </span>
                              </div>
                              <p className="text-xs text-black mt-0.5">{phaseDesc}</p>
                              {selectedApplicant.direct_interview_location && <p className="mt-2 text-sm font-semibold text-black">Interview location: {selectedApplicant.direct_interview_location}</p>}
                            </div>
                          </div>

                          {/* Verification History / Remarks */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {selectedApplicant.tele_volunteer_suggestion && (
                              <div className="bg-white p-3.5 rounded-md border border-brand/60">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-black/65 block mb-1">
                                  Phase 1 Televerification ({selectedApplicant.tele_volunteer_name || selectedApplicant.volunteer_name || "Volunteer"}):
                                </span>
                                <p className="text-xs font-bold text-black italic">
                                  &quot;{selectedApplicant.tele_volunteer_suggestion || selectedApplicant.volunteer_suggestion}&quot;
                                </p>
                              </div>
                            )}
                            {selectedApplicant.physical_volunteer_suggestion && (
                              <div className="bg-white p-3.5 rounded-md border border-brand/60">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-black block mb-1">
                                  Phase 2 Physical Verification ({selectedApplicant.physical_volunteer_name || "Volunteer"}):
                                </span>
                                <p className="text-xs font-bold text-black italic">
                                  &quot;{selectedApplicant.physical_volunteer_suggestion}&quot;
                                </p>
                                <p className="mt-2 text-xs text-black">{selectedApplicant.physical_student_description}</p>
                                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                                  {PHYSICAL_PHOTO_SLOTS.map(({ key, title }) => {
                                    const url = getPhysicalPhotoUrl(selectedApplicant.physical_verification_photos?.[key] || selectedApplicant[key]);
                                    return url && (
                                      <a key={key} href={url} target="_blank" rel="noreferrer">
                                        <img src={url} alt={title} className="w-full aspect-square rounded-lg object-cover" />
                                        <span className="text-xs">{title}</span>
                                      </a>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>

                          {phaseBadge !== "Phase 3 Active" && selectedApplicant.video_volunteer_suggestion && (
                            <div className="rounded-md border border-brand/60 bg-white p-3.5">
                              <h5 className="text-xs font-bold">Phase 3 interview suggestion</h5>
                              <p className="mt-1 whitespace-pre-wrap text-sm">{selectedApplicant.video_volunteer_suggestion}</p>
                            </div>
                          )}

                          {/* Online Orientation Card */}
                          {(selectedApplicant.status === "physical_verification_done" ||
                            selectedApplicant.status === "home_visit_done" ||
                            selectedApplicant.status === "orientation_scheduled") && (
                              <div className="bg-white p-4.5 rounded-lg border-2 border-brand/60 space-y-3">
                                <div className="flex items-center justify-between gap-3 flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-brand/15 text-black flex items-center justify-center border border-brand/60">
                                      <CalendarDaysIcon className="w-5 h-5 stroke-[2.2]" />
                                    </div>
                                    <div>
                                      <span className="text-xs font-heading font-bold text-black uppercase tracking-wider block">
                                        Online Orientation Meeting
                                      </span>
                                      <span className="text-[11px] text-black/65">
                                        {selectedApplicant.status === "orientation_scheduled" && selectedApplicant.orientation_start_at && selectedApplicant.orientation_end_at
                                          ? `${new Date(selectedApplicant.orientation_start_at).toLocaleString()} – ${new Date(selectedApplicant.orientation_end_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                                          : "Schedule an orientation meeting link & time window before Phase 3 Panel Assignment."}
                                      </span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => openOrientationModal([selectedApplicant.id])}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-black text-white rounded-lg text-xs font-heading font-bold uppercase tracking-wider transition cursor-pointer"
                                  >
                                    <CalendarDaysIcon className="w-4 h-4 stroke-[2.2]" />
                                    <span>{selectedApplicant.status === "orientation_scheduled" ? "Reschedule Orientation" : "Schedule Orientation"}</span>
                                  </button>
                                </div>

                                {selectedApplicant.status === "orientation_scheduled" && selectedApplicant.orientation_meet_link && (
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-black/5 rounded-md border border-black/15">
                                    <div className="min-w-0 flex-1">
                                      <span className="text-[10px] uppercase font-bold text-black/65 block mb-0.5">
                                        Orientation Meeting Link (Auto-advances to Phase 3 after end time)
                                      </span>
                                      <a
                                        href={selectedApplicant.orientation_meet_link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs font-mono font-bold text-black hover:underline truncate block"
                                      >
                                        {selectedApplicant.orientation_meet_link}
                                      </a>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard.writeText(selectedApplicant.orientation_meet_link);
                                          alert("Orientation link copied!");
                                        }}
                                        className="px-3 py-1.5 bg-white hover:bg-black/5 text-black border border-black/15 rounded-lg text-xs font-bold cursor-pointer"
                                      >
                                        Copy Link
                                      </button>
                                      <a
                                        href={selectedApplicant.orientation_meet_link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-black text-white rounded-lg text-xs font-heading font-bold uppercase tracking-wider cursor-pointer"
                                      >
                                        <VideoCameraIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                                        <span>Join Orientation</span>
                                      </a>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                          {/* Phase 3 Interview Panelists & Google Meet Card */}
                          {selectedApplicant.status === "video_interview_in_progress" && (() => {
                            const hasPanelAssigned = Boolean(
                              selectedApplicant.panel_subadmin_email &&
                              selectedApplicant.panel_alumni_1_email &&
                              selectedApplicant.panel_alumni_2_email
                            );
                            const isAssignedSubAdmin =
                              Boolean(currentAdminEmail) &&
                              String(selectedApplicant.panel_subadmin_email || "").trim().toLowerCase() === currentAdminEmail;
                            const panelists = [
                              {
                                roleLabel: "Sub-Admin Panelist",
                                name: selectedApplicant.panel_subadmin_name,
                                email: selectedApplicant.panel_subadmin_email,
                                suggestion: selectedApplicant.panel_subadmin_suggestion,
                              },
                              {
                                roleLabel: "Alumni Panelist 1",
                                name: selectedApplicant.panel_alumni_1_name,
                                email: selectedApplicant.panel_alumni_1_email,
                                suggestion: selectedApplicant.panel_alumni_1_suggestion,
                              },
                              {
                                roleLabel: "Alumni Panelist 2",
                                name: selectedApplicant.panel_alumni_2_name,
                                email: selectedApplicant.panel_alumni_2_email,
                                suggestion: selectedApplicant.panel_alumni_2_suggestion,
                              },
                            ];

                            return (
                              <div className="bg-white p-4.5 rounded-lg border-2 border-brand/60 space-y-4">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-brand/15 text-black flex items-center justify-center border border-brand/60">
                                      <UserGroupIcon className="w-5 h-5 stroke-[2.2]" />
                                    </div>
                                    <div>
                                      <span className="text-xs font-heading font-bold text-black uppercase tracking-wider block">
                                        Phase 3 Interview Panel (1 Sub-Admin + 2 Alumni)
                                      </span>
                                      <span className="text-[11px] text-black/65">
                                        {hasPanelAssigned
                                          ? "3 panelists assigned. Panelists receive the full application and Phase 1 & 2 reports in their portal."
                                          : "Assign 1 Sub-Admin and 2 Alumni to conduct the Phase 3 Video Call Interview."}
                                      </span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={openAssignPanelistsModal}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-black hover:bg-black/90 text-white rounded-lg text-xs font-heading font-bold uppercase tracking-wider transition cursor-pointer"
                                  >
                                    <UserPlusIcon className="w-4 h-4 stroke-[2.2]" />
                                    <span>{hasPanelAssigned ? "Reassign Panelists" : "Assign Panelists"}</span>
                                  </button>
                                </div>

                                {hasPanelAssigned && (
                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    {panelists.map((p, idx) => (
                                      <div key={idx} className="p-3 rounded-md border border-black/15 bg-black/5 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-black/65">{p.roleLabel}</span>
                                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.suggestion ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
                                            {p.suggestion ? "Submitted" : "Pending"}
                                          </span>
                                        </div>
                                        <p className="text-xs font-bold text-black truncate">{p.name}</p>
                                        <p className="text-[11px] text-black/65 truncate">{p.email}</p>
                                        {p.suggestion && (
                                          <p className="mt-1.5 p-2 rounded bg-white border border-black/10 text-xs text-black italic">
                                            &quot;{p.suggestion}&quot;
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-black/5 rounded-md border border-black/15">
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[10px] uppercase font-bold text-black/65 block mb-0.5">
                                      Google Meet Room URL (Shared with Panelists &amp; Student)
                                    </span>
                                    <a
                                      href={selectedApplicant.video_interview_link || selectedApplicant.google_meet_link || "https://meet.google.com"}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs font-mono font-bold text-black hover:underline truncate block"
                                    >
                                      {selectedApplicant.video_interview_link || selectedApplicant.google_meet_link || "Generated automatically when panelists are assigned"}
                                    </a>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {(selectedApplicant.video_interview_link || selectedApplicant.google_meet_link) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const link = selectedApplicant.video_interview_link || selectedApplicant.google_meet_link || "https://meet.google.com";
                                          navigator.clipboard.writeText(link);
                                          alert("Google Meet link copied to clipboard!");
                                        }}
                                        className="px-3 py-1.5 bg-white hover:bg-black/5 text-black border border-black/15 rounded-lg text-xs font-bold transition cursor-pointer"
                                      >
                                        Copy Link
                                      </button>
                                    )}
                                    {isAssignedSubAdmin && (selectedApplicant.video_interview_link || selectedApplicant.google_meet_link) && (
                                      <a
                                        href={selectedApplicant.video_interview_link || selectedApplicant.google_meet_link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-black text-white rounded-lg text-xs font-heading font-bold uppercase tracking-wider transition cursor-pointer"
                                      >
                                        <VideoCameraIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                                        <span>Join Interview</span>
                                      </a>
                                    )}
                                  </div>
                                </div>

                                {isAssignedSubAdmin && (
                                  <VideoInterviewSuggestion
                                    key={`${selectedApplicant.id}-panel`}
                                    id={selectedApplicant.id}
                                    isPanelist={true}
                                    label="Your Sub-Admin Panelist Suggestion (with Mic & Transcript)"
                                    saved={selectedApplicant.panel_subadmin_suggestion || ""}
                                    onSaved={(suggestion) => {
                                      const update = (app: any) =>
                                        app?.id === selectedApplicant.id
                                          ? { ...app, panel_subadmin_suggestion: suggestion }
                                          : app;
                                      setSelectedApplicant(update);
                                      setApplications((previous) => previous.map(update));
                                    }}
                                  />
                                )}
                              </div>
                            );
                          })()}

                          {/* Decision Bar */}
                          <div className="pt-2 border-t border-brand/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                            <span className="text-xs text-black font-medium">
                              Admin decision for {phaseTitle}:
                            </span>
                            <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto justify-end">
                              {(() => {
                                const submittedPanelCount = [
                                  selectedApplicant.panel_subadmin_suggestion,
                                  selectedApplicant.panel_alumni_1_suggestion,
                                  selectedApplicant.panel_alumni_2_suggestion,
                                ].filter((s) => Boolean(String(s || "").trim())).length;
                                const isWaitingForPanelists =
                                  selectedApplicant.status === "video_interview_in_progress" && submittedPanelCount < 3;

                                if (isWaitingForPanelists) {
                                  return (
                                    <span className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-brand/15 text-black border border-brand/60 rounded-md text-xs font-bold">
                                      <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
                                      <span>Waiting for all 3 panelist suggestions ({submittedPanelCount}/3 submitted)</span>
                                    </span>
                                  );
                                }

                                return currentAction ? (
                                  <button
                                    type="button"
                                    disabled={isAdvancingPhase}
                                    onClick={handleMoveNextPhase}
                                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                  >
                                    {isAdvancingPhase ? (
                                      <>
                                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        <span>Advancing...</span>
                                      </>
                                    ) : (
                                      <>
                                        <currentAction.icon className="w-4 h-4 text-white stroke-[2.5]" />
                                        <span>{currentAction.buttonText}</span>
                                        <ArrowRightIcon className="w-3.5 h-3.5" />
                                      </>
                                    )}
                                  </button>
                                ) : null;
                              })()}

                              <button
                                type="button"
                                onClick={() => setIsRejectModalOpen(true)}
                                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-brand/15 text-black border border-brand/60 hover:border-brand font-heading font-bold text-xs uppercase tracking-wider rounded-md cursor-pointer"
                              >
                                <XCircleIcon className="w-4 h-4 text-black/65" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const isVolunteerAssigned = Boolean(
                      selectedApplicant.volunteer_name &&
                      selectedApplicant.volunteer_name.trim() !== "" &&
                      selectedApplicant.volunteer_name !== "Admin Review"
                    );
                    const hasVolunteerFeedback = Boolean(
                      selectedApplicant.volunteer_suggestion &&
                      selectedApplicant.volunteer_suggestion.trim() !== "" &&
                      !selectedApplicant.volunteer_suggestion.startsWith("Application rejected")
                    );

                    // 1. Fresh Application (Starting state): No volunteer assigned yet.
                    if (!isVolunteerAssigned && !hasVolunteerFeedback) {
                      return null;
                    }

                    // Phase 1: Volunteer Assigned, waiting for suggestion:
                    if (!hasVolunteerFeedback) {
                      return (
                        <div className="p-5 rounded-lg border bg-brand/10 border-brand/60">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-heading font-bold text-sm text-black uppercase tracking-wider">
                                    First Phase: Volunteer Televerification
                                  </h4>
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-brand/15 border border-brand/60 text-black text-xs font-bold rounded-lg">
                                    <UserIcon className="w-3.5 h-3.5 text-black" />
                                    Assigned Volunteer: {selectedApplicant.volunteer_name}
                                  </span>
                                </div>
                                <p className="text-xs text-black mt-0.5">
                                  Telephonic verification in progress by assigned volunteer.
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand/15 text-black text-[11px] font-bold rounded-lg border border-brand/60">
                                <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
                                Waiting for Volunteer Suggestion
                              </span>
                              <button
                                type="button"
                                onClick={() => openVolunteerAssignment("televerification")}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-brand/15 text-black text-xs font-bold rounded-md border border-brand/60 transition cursor-pointer"
                              >
                                <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                                <span>Reassign Volunteer</span>
                              </button>
                            </div>
                          </div>

                          <div className="mt-4">
                            {editingVolunteerId === selectedApplicant.id ? (
                              <div className="space-y-3 bg-white p-4 rounded-md border border-brand/60">
                                <label className="block text-xs font-bold text-black">
                                  Enter Volunteer Feedback / Suggestion:
                                </label>
                                <textarea
                                  value={volunteerNoteInput}
                                  onChange={(e) => setVolunteerNoteInput(e.target.value)}
                                  placeholder="Enter volunteer suggestion (e.g., student verified via phone call, genuine financial need, mother is daily wage worker, strongly recommended for support)..."
                                  rows={3}
                                  className="w-full text-xs p-3 bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand text-black font-medium"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingVolunteerId(null);
                                      setVolunteerNoteInput("");
                                    }}
                                    className="px-3 py-1.5 text-xs font-bold text-black hover:bg-black/10 rounded-lg transition cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingVolunteerNote}
                                    onClick={() => handleSaveVolunteerNote(selectedApplicant.id)}
                                    className="px-4 py-1.5 text-xs font-bold text-black bg-brand hover:brightness-95 rounded-lg transition cursor-pointer"
                                  >
                                    {isSavingVolunteerNote ? "Saving..." : "Save Suggestion"}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="bg-white p-4 rounded-md border border-brand/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-black block mb-1">
                                    Telephonic Verification Status:
                                  </span>
                                  <p className="text-xs text-black font-medium leading-relaxed">
                                    Waiting for volunteer suggestion. Assigned volunteer{" "}
                                    <strong className="text-black font-bold">{selectedApplicant.volunteer_name}</strong>{" "}
                                    is conducting telephonic verification. Once the suggestion is submitted, the decision options to Move to Phase 2 (Physical Verification) or Reject will appear here.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVolunteerId(selectedApplicant.id);
                                    setVolunteerNoteInput(selectedApplicant.volunteer_suggestion || "");
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black/5 hover:bg-brand/15 text-black hover:text-black border border-black/15 hover:border-brand/60 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition"
                                  title="Enter volunteer feedback manually"
                                >
                                  <PencilSquareIcon className="w-3.5 h-3.5 text-black" />
                                  <span>Record Suggestion</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    // Phase 1: Volunteer Suggestion Submitted
                    return (
                      <div className="p-5 rounded-lg border bg-brand/10 border-brand/60">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-heading font-bold text-sm text-black uppercase tracking-wider">
                                  First Phase: Volunteer Verification & Remarks
                                </h4>
                                {selectedApplicant.volunteer_name && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-brand/15 border border-brand/60 text-black text-xs font-bold rounded-lg">
                                    <UserIcon className="w-3.5 h-3.5" />
                                    Verified by: {selectedApplicant.volunteer_name}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-black mt-0.5">
                                Telephonic verification feedback submitted by assigned volunteer.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-3 py-1 bg-brand/15 text-black text-[11px] font-bold rounded-lg border border-brand/60">
                              <CheckIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> Phase 1 Feedback Recorded
                            </span>
                            <button
                              type="button"
                              onClick={() => openVolunteerAssignment("televerification")}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-brand/15 text-black text-xs font-bold rounded-md border border-brand/60 transition cursor-pointer"
                            >
                              <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                              <span>Reassign Volunteer</span>
                            </button>
                          </div>
                        </div>

                        <div className="mt-4">
                          {editingVolunteerId === selectedApplicant.id ? (
                            <div className="space-y-3 bg-white p-4 rounded-md border border-brand/60">
                              <textarea
                                value={volunteerNoteInput}
                                onChange={(e) => setVolunteerNoteInput(e.target.value)}
                                placeholder="Enter volunteer feedback..."
                                rows={4}
                                className="w-full text-xs p-3 bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand text-black font-medium"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVolunteerId(null);
                                    setVolunteerNoteInput("");
                                  }}
                                  className="px-3 py-1.5 text-xs font-bold text-black hover:bg-black/10 rounded-lg transition cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingVolunteerNote}
                                  onClick={() => handleSaveVolunteerNote(selectedApplicant.id)}
                                  className="px-4 py-1.5 text-xs font-bold text-black bg-brand hover:brightness-95 rounded-lg transition cursor-pointer"
                                >
                                  {isSavingVolunteerNote ? "Saving..." : "Save Suggestion"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* ================= VOLUNTEER SUGGESTION CARD WITH BOUND ACTIONS ================= */
                            <div className="bg-white p-4.5 rounded-lg border-2 border-brand/60 space-y-4">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-black animate-pulse" />
                                    Volunteer Suggestion / Feedback:
                                  </span>
                                  <div className="flex items-center gap-3">
                                    {selectedApplicant.volunteer_name && (
                                      <span className="text-[11px] text-black font-medium">
                                        Verified by Volunteer:{" "}
                                        <strong className="text-black font-bold">
                                          {selectedApplicant.volunteer_name}
                                        </strong>
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingVolunteerId(selectedApplicant.id);
                                        setVolunteerNoteInput(selectedApplicant.volunteer_suggestion || "");
                                      }}
                                      className="text-[11px] text-black/65 hover:text-black font-semibold cursor-pointer underline"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                </div>
                                <div className="p-3.5 bg-brand/15 border border-brand/60 rounded-md">
                                  <p className="text-sm font-bold text-black leading-relaxed italic">
                                    &quot;{selectedApplicant.volunteer_suggestion}&quot;
                                  </p>
                                </div>
                              </div>

                              {/* BOUND ACTIONS: Move to Phase 2 (Physical Verification) & Reject */}
                              <div className="pt-3 border-t border-black/15 flex flex-col sm:flex-row items-center justify-between gap-3">
                                <span className="text-xs text-black/65 font-medium">
                                  Admin decision for Phase 1:
                                </span>
                                <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto justify-end">
                                  <button
                                    type="button"
                                    disabled={isAdvancingPhase || selectedApplicant.status === "rejected"}
                                    onClick={handleMoveNextPhase}
                                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                    title="Approve televerification and advance applicant to Second Phase: Physical Verification"
                                  >
                                    {isAdvancingPhase ? (
                                      <>
                                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        <span>Advancing...</span>
                                      </>
                                    ) : (
                                      <>
                                        <HomeModernIcon className="w-4 h-4 text-white stroke-[2.5]" />
                                        <span>Move to Phase 2 (Physical Verification)</span>
                                        <ArrowRightIcon className="w-3.5 h-3.5" />
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setIsRejectModalOpen(true)}
                                    disabled={selectedApplicant.status === "rejected"}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                    title="Reject application based on televerification"
                                  >
                                    <XCircleIcon className="w-4 h-4 text-black/65" />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>


                {/* Single Scroll Sections Container */}
                <div className="space-y-6 text-xs text-black">
                  {selectedApplicant.priority_score !== undefined && (
                    <section className="print:hidden rounded-lg border border-brand/60 bg-brand/10 p-4 sm:p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="px-3 py-1 rounded-md bg-black text-brand font-mono font-bold text-sm">
                            {selectedApplicant.priority_score} / 100
                          </span>
                          <span className="font-heading font-bold text-sm text-black">
                            {selectedApplicant.priority_tier}
                          </span>
                        </div>
                        {selectedApplicant.score_breakdown && (
                          <span className="text-[11px] font-mono text-black/75">
                            Family: {selectedApplicant.score_breakdown.family}/40 • Economic: {selectedApplicant.score_breakdown.economic}/25 • Academic: {selectedApplicant.score_breakdown.academic}/35
                          </span>
                        )}
                      </div>
                      {Array.isArray(selectedApplicant.score_reasons) && selectedApplicant.score_reasons.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {selectedApplicant.score_reasons.map((reason: string, idx: number) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 rounded-md bg-white border border-black/15 text-[11px] font-semibold text-black"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                  <AdmissionDetails sections={selectedApplicant.reviewSections} />

                  {/* SECTION 8: DOCUMENTS CHECKLIST */}
                  <section id="sec-documents" className="scroll-mt-6 space-y-4 rounded-lg border border-black/15 bg-black/5 p-5 sm:p-6">
                    <div className="flex items-center gap-2 pb-2 border-b border-black/15">
                      <h4 className="font-heading font-bold text-sm text-black uppercase tracking-wider">
                        Document Uploads & Checklist
                      </h4>
                    </div>
                    <div className="p-4 bg-black/5 border border-black/15 rounded-lg">
                      <div className="flex items-center justify-between">
                        <span className="font-heading font-bold text-sm text-black">Uploaded Documents</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                        {[
                          { label: "Student Photograph", url: selectedApplicant.studentPhoto || selectedApplicant.student_photo },
                          { label: "10th Marksheet", url: selectedApplicant.document10thMarksheet || selectedApplicant.document_10th_marksheet },
                          { label: "12th Marksheet", url: selectedApplicant.document12thMarksheet || selectedApplicant.document_12th_marksheet },
                          { label: "Aadhaar Document", url: selectedApplicant.documentAadhaarCard || selectedApplicant.document_aadhaar_card },
                        ].map((doc, idx) => (
                          <div key={idx} className="p-3 bg-white rounded-md border border-black/15 flex flex-col justify-between gap-2">
                            <span className="font-semibold text-black text-xs">{doc.label}</span>
                            {doc.url ? (
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/15">
                                <span className="font-bold text-black text-[11px] flex items-center gap-1">
                                  <CheckBadgeIcon className="w-3.5 h-3.5 text-black/65" /> Uploaded
                                </span>
                                <button
                                  type="button"
                                  aria-label={`View ${doc.label}`}
                                  onPointerEnter={() => warmPreview(doc.url)}
                                  onFocus={() => warmPreview(doc.url)}
                                  onPointerDown={() => warmPreview(doc.url)}
                                  onClick={() => setPreviewImage({ url: applicationDocumentUrl(doc.url), title: doc.label })}
                                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-black hover:underline"
                                >
                                  <EyeIcon className="w-3.5 h-3.5" /> View
                                </button>
                              </div>
                            ) : (
                              <div className="pt-1 border-t border-black/15 text-black/65 text-[11px] italic">
                                Not provided
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 bg-brand/15 border border-brand/60 rounded-lg text-xs text-black">
                      <p className="font-bold">Applicant Declaration</p>
                      <p className="mt-1 text-black">
                        "I hereby declare that all details furnished in this application are true and correct to the best of my knowledge and belief. I agree to abide by the rules of Maatram Foundation."
                      </p>
                    </div>
                  </section>

                  {/* End of Application Actions: Starting state vs Assigned vs Suggestion recorded */}
                  {(() => {
                    // 0. REJECTED STATE: Reject means reject done. No reassign volunteer, no suggestions.
                    if (selectedApplicant.status === "rejected") {
                      return (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t-2 border-black/15 print:hidden">
                          <div className="text-xs text-black font-semibold flex items-center gap-2">
                            <XCircleIcon className="w-5 h-5 text-black shrink-0" />
                            <span>This application has been rejected by Admin. Notification email has been sent to the student.</span>
                          </div>
                          <div>
                            <span className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand/15 text-black border border-brand/60 font-heading font-bold text-xs uppercase tracking-wider rounded-md">
                              <XCircleIcon className="w-4 h-4 text-black stroke-[2.5]" />
                              <span>Application Rejected</span>
                            </span>
                          </div>
                        </div>
                      );
                    }

                    const isVolunteerAssigned = Boolean(
                      selectedApplicant.volunteer_name &&
                      selectedApplicant.volunteer_name.trim() !== "" &&
                      selectedApplicant.volunteer_name !== "Admin Review"
                    );
                    const hasVolunteerFeedback = Boolean(
                      selectedApplicant.volunteer_suggestion &&
                      selectedApplicant.volunteer_suggestion.trim() !== "" &&
                      !selectedApplicant.volunteer_suggestion.startsWith("Application rejected")
                    );

                    return (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t-2 border-black/15 print:hidden">
                        <div className="text-xs text-black/65">
                          {selectedApplicant.status === "selected" ? (
                            <span className="font-semibold text-black">
                              Application closed &amp; admission confirmed for the Maatram Community.
                            </span>
                          ) : (
                            <>
                              {!isVolunteerAssigned && !hasVolunteerFeedback && (
                                <span className="font-semibold text-black">
                                  Applicant Review: Review the complete application details above and assign a volunteer for televerification or reject.
                                </span>
                              )}
                              {isVolunteerAssigned && !hasVolunteerFeedback && (
                                <span className="font-semibold text-black flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
                                  Waiting for volunteer suggestion from <strong className="text-black">{selectedApplicant.volunteer_name}</strong>
                                </span>
                              )}
                              {hasVolunteerFeedback && (
                                <span className="font-semibold text-black flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-black" />
                                  Volunteer suggestion recorded — choose next action below:
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-3 flex-wrap w-full sm:w-auto justify-end">
                          {/* 4-PHASE ACTIONS IN BOTTOM BAR */}
                          {(() => {
                            const isFinalSelected =
                              selectedApplicant.status === "selected";

                            if (isFinalSelected) {
                              return (
                                <span className="inline-flex items-center gap-2 px-6 py-3 bg-brand/15 text-black border border-brand/60 font-heading font-bold text-xs uppercase tracking-wider rounded-md">
                                  <CheckBadgeIcon className="w-4 h-4 text-black stroke-[2.5]" />
                                  <span>Admission Confirmed</span>
                                </span>
                              );
                            }

                            const currentAction = getNextPhaseAction(selectedApplicant.status);

                            // Active Phase 2 (Physical Verification):
                            if (
                              selectedApplicant.status === "telephonic_done" ||
                              selectedApplicant.status === "televerification_done" ||
                              selectedApplicant.status === "physical_verification_in_progress"
                            ) {
                              const hasPhysicalVol = Boolean(
                                selectedApplicant.physical_volunteer_name &&
                                selectedApplicant.physical_volunteer_name.trim() !== ""
                              );
                              const hasPhysicalSugg = Boolean(
                                (selectedApplicant.physical_volunteer_suggestion &&
                                  selectedApplicant.physical_volunteer_suggestion.trim() !== "") ||
                                (selectedApplicant.physical_student_description &&
                                  selectedApplicant.physical_student_description.trim() !== "")
                              );

                              if (!hasPhysicalVol) {
                                return (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openVolunteerAssignment("physical")}
                                      className="inline-flex items-center gap-2 px-6 py-3 bg-brand hover:brightness-95 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                    >
                                      <UserPlusIcon className="w-4 h-4 text-black stroke-[2.5]" />
                                      <span>Assign Volunteer for Physical Verification</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setIsRejectModalOpen(true)}
                                      className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                    >
                                      <XCircleIcon className="w-4 h-4 text-black/65" />
                                      <span>Reject</span>
                                    </button>
                                  </>
                                );
                              }

                              if (!hasPhysicalSugg) {
                                return (
                                  <>
                                    <span className="inline-flex items-center gap-1.5 px-4 py-3 bg-brand/15 text-black border border-brand/60 rounded-md text-xs font-bold">
                                      <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
                                      <span>Waiting for Physical Verification Report</span>
                                    </span>

                                    <button
                                      type="button"
                                      onClick={() => openVolunteerAssignment("physical")}
                                      className="inline-flex items-center gap-1.5 px-4 py-3 bg-black/5 hover:bg-black/10 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md border border-black/15 transition cursor-pointer"
                                      title="Reassign physical verification volunteer"
                                    >
                                      <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                                      <span>Reassign Volunteer</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setIsRejectModalOpen(true)}
                                      className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                    >
                                      <XCircleIcon className="w-4 h-4 text-black/65" />
                                      <span>Reject</span>
                                    </button>
                                  </>
                                );
                              }

                              return (
                                <>
                                  {currentAction && (
                                    <button
                                      type="button"
                                      disabled={isAdvancingPhase}
                                      onClick={handleMoveNextPhase}
                                      className="inline-flex items-center gap-2 px-6 py-3 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                      title={currentAction.buttonText}
                                    >
                                      {isAdvancingPhase ? (
                                        <>
                                          <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                          <span>Advancing...</span>
                                        </>
                                      ) : (
                                        <>
                                          <currentAction.icon className="w-4 h-4 text-white stroke-[2.5]" />
                                          <span>{currentAction.buttonText}</span>
                                          <ArrowRightIcon className="w-3.5 h-3.5 text-white/80" />
                                        </>
                                      )}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => openVolunteerAssignment("physical")}
                                    className="inline-flex items-center gap-1.5 px-4 py-3 bg-black/5 hover:bg-black/10 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md border border-black/15 transition cursor-pointer"
                                    title="Reassign physical verification volunteer"
                                  >
                                    <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                                    <span>Reassign Volunteer</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setIsRejectModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                  >
                                    <XCircleIcon className="w-4 h-4 text-black/65" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              );
                            }

                            // Active Phase 3 or 4:
                            if (
                              selectedApplicant.status === "physical_verification_done" ||
                              selectedApplicant.status === "home_visit_done" ||
                              selectedApplicant.status === "orientation_scheduled" ||
                              selectedApplicant.status === "video_interview_in_progress" ||
                              selectedApplicant.status === "video_interview_done" ||
                              selectedApplicant.status === "shortlisted" ||
                              selectedApplicant.status === "direct_interview_in_progress" ||
                              selectedApplicant.status === "direct_interview_done"
                            ) {
                              const submittedPanelCount = [
                                selectedApplicant.panel_subadmin_suggestion,
                                selectedApplicant.panel_alumni_1_suggestion,
                                selectedApplicant.panel_alumni_2_suggestion,
                              ].filter((s) => Boolean(String(s || "").trim())).length;
                              const isWaitingForPanelists =
                                selectedApplicant.status === "video_interview_in_progress" && submittedPanelCount < 3;

                              return (
                                <>
                                  {isWaitingForPanelists ? (
                                    <span className="inline-flex items-center gap-1.5 px-4 py-3 bg-brand/15 text-black border border-brand/60 rounded-md text-xs font-bold">
                                      <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
                                      <span>Waiting for all 3 panelist suggestions ({submittedPanelCount}/3 submitted)</span>
                                    </span>
                                  ) : currentAction && (
                                    <button
                                      type="button"
                                      disabled={isAdvancingPhase}
                                      onClick={handleMoveNextPhase}
                                      className="inline-flex items-center gap-2 px-6 py-3 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                      title={currentAction.buttonText}
                                    >
                                      {isAdvancingPhase ? (
                                        <>
                                          <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                          <span>Advancing...</span>
                                        </>
                                      ) : (
                                        <>
                                          <currentAction.icon className="w-4 h-4 text-white stroke-[2.5]" />
                                          <span>{currentAction.buttonText}</span>
                                          <ArrowRightIcon className="w-3.5 h-3.5 text-white/80" />
                                        </>
                                      )}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setIsRejectModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                  >
                                    <XCircleIcon className="w-4 h-4 text-black/65" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              );
                            }

                            // Phase 1 Starting state: No volunteer assigned yet
                            if (!isVolunteerAssigned && !hasVolunteerFeedback) {
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openVolunteerAssignment("televerification")}
                                    className="inline-flex items-center gap-2 px-6 py-3 bg-brand hover:brightness-95 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                  >
                                    <UserPlusIcon className="w-4 h-4 text-black stroke-[2.5]" />
                                    <span>Assign Volunteer for Televerification</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setIsRejectModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                  >
                                    <XCircleIcon className="w-4 h-4 text-black/65" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              );
                            }

                            // Phase 1 Volunteer assigned, waiting for suggestion
                            if (isVolunteerAssigned && !hasVolunteerFeedback) {
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openVolunteerAssignment("televerification")}
                                    className="inline-flex items-center gap-2 px-5 py-3 bg-brand/15 hover:bg-brand/30 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md border border-brand/60 transition cursor-pointer"
                                  >
                                    <UserPlusIcon className="w-4 h-4 text-black stroke-[2.5]" />
                                    <span>Reassign Volunteer</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setIsRejectModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                  >
                                    <XCircleIcon className="w-4 h-4 text-black/65" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              );
                            }

                            // Phase 1 Volunteer suggestion recorded
                            return (
                              <>
                                <button
                                  type="button"
                                  disabled={isAdvancingPhase}
                                  onClick={handleMoveNextPhase}
                                  className="inline-flex items-center gap-2 px-6 py-3 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                                  title="Approve televerification and move to Phase 2 (Physical Verification)"
                                >
                                  {isAdvancingPhase ? (
                                    <>
                                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                      <span>Advancing...</span>
                                    </>
                                  ) : (
                                    <>
                                      <HomeModernIcon className="w-4 h-4 text-white stroke-[2.5]" />
                                      <span>Move to Phase 2 (Physical Verification)</span>
                                      <ArrowRightIcon className="w-3.5 h-3.5 text-white/80" />
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setIsRejectModalOpen(true)}
                                  className="inline-flex items-center gap-2 px-5 py-3 font-heading font-bold text-xs uppercase tracking-wider rounded-md border bg-white hover:bg-brand/15 text-black border-brand/60 hover:border-brand cursor-pointer"
                                >
                                  <XCircleIcon className="w-4 h-4 text-black/65" />
                                  <span>Reject</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openVolunteerAssignment("televerification")}
                                  className="inline-flex items-center gap-1.5 px-4 py-3 bg-black/5 hover:bg-black/10 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md border border-black/15 transition cursor-pointer"
                                  title="Change assigned volunteer"
                                >
                                  <UserPlusIcon className="w-3.5 h-3.5 text-black" />
                                  <span>Reassign</span>
                                </button>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          ) : (
            /* ================= REGULAR TABLE LIST VIEW ================= */
            <>
              {/* Title & Banner with Export CSV */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="font-heading font-bold text-2xl sm:text-3xl text-black tracking-tight">
                    Applicants Details
                  </h1>
                  <p className="font-primary text-xs sm:text-sm text-black mt-1">
                    Review and manage student applications for the Maatram Foundation 2025-26 program.
                  </p>
                </div>

                {/* Single Export Excel Button */}
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-heading font-bold text-black bg-brand hover:brightness-95 rounded-md transition cursor-pointer border border-brand"
                  title="Download complete student details as Excel (.xlsx) with Volunteer Suggestion column"
                >
                  <TableCellsIcon className="w-4 h-4 stroke-[2.2]" />
                  <span>Export Excel</span>
                </button>
              </div>

              {/* Error message */}
              {errorMessage && (
                <div className="p-4 bg-brand/15 border border-brand/60 rounded-lg text-xs text-black font-medium flex items-center justify-between">
                  <span>{errorMessage}</span>
                  <button
                    onClick={fetchApplications}
                    className="underline font-bold text-black cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Status update alert toast */}
              {statusUpdateMessage && (
                <div className="p-3 bg-brand/15 border border-brand/60 rounded-lg text-xs text-black font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircleIcon className="w-4 h-4 text-black" />
                  <span>{statusUpdateMessage}</span>
                </div>
              )}

              {/* 2. Search, Filter & Controls Bar */}
              <section className="bg-white border border-black/15 rounded-lg p-4 space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-3">
                {/* Search Box */}
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <MagnifyingGlassIcon className="w-4 h-4 text-black/65" />
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by student name, application no, mobile, email, or district..."
                    className="w-full bg-black/5 border border-black/15 rounded-md pl-10 pr-4 py-2.5 text-xs text-black placeholder-black/65 focus:outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20 transition"
                  />
                </div>

                {/* Status Filter */}
                <div className="flex items-center gap-2 flex-wrap">
                  {applications.some((a) => a.status === "physical_verification_done" || a.status === "home_visit_done") && (
                    <button
                      type="button"
                      onClick={() => openOrientationModal()}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-md text-xs font-bold bg-black text-white hover:bg-black/90 transition cursor-pointer"
                    >
                      <CalendarDaysIcon className="w-4 h-4" />
                      <span>
                        Schedule Orientation ({applications.filter((a) => a.status === "physical_verification_done" || a.status === "home_visit_done").length} Ready)
                      </span>
                    </button>
                  )}
                  {currentAdminEmail && applications.some((a) => String(a.panel_subadmin_email || "").trim().toLowerCase() === currentAdminEmail) && (
                    <button
                      type="button"
                      onClick={() => setOnlyMyPanelTasks((v) => !v)}
                      className={`px-3 py-2.5 rounded-md text-xs font-bold border transition cursor-pointer ${onlyMyPanelTasks
                        ? "bg-black text-white border-black"
                        : "bg-brand/15 text-black border-brand/60 hover:bg-brand/25"
                        }`}
                    >
                      My Panelist Interviews ({applications.filter((a) => String(a.panel_subadmin_email || "").trim().toLowerCase() === currentAdminEmail).length})
                    </button>
                  )}

                  {/* Recommendation Tier Filter */}
                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    aria-label="Filter by recommendation"
                    className="bg-black/5 border border-black/15 rounded-md px-3 py-2.5 text-xs font-semibold text-black focus:outline-none focus:border-brand cursor-pointer"
                  >
                    <option value="all">All Recommendations</option>
                    <option value="Strong Recommend">Strong Recommend</option>
                    <option value="Good Candidate">Good Candidate</option>
                    <option value="Needs Review">Needs Review</option>
                    <option value="Rejection Suggested">Rejection Suggested</option>
                  </select>
                </div>
              </section>

              {/* 3. Applicants Table */}
              <section className="bg-white border border-black/15 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-black/15 flex items-center justify-between">
                  <div>
                    <h2 className="font-heading font-bold text-base sm:text-lg text-black">
                      Applicant Records
                    </h2>
                    <p className="text-xs text-black/65 mt-0.5">
                      Showing {filteredApplications.length} of {applications.length} students
                    </p>
                  </div>

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-xs font-bold text-black hover:text-black underline cursor-pointer"
                    >
                      Clear Search
                    </button>
                  )}
                </div>

                {filteredApplications.length === 0 ? (
                  <div className="py-20 text-center text-black/65 text-xs">
                    <DocumentTextIcon className="w-10 h-10 mx-auto text-black/65 mb-2" />
                    <p className="font-bold text-black">No applicants found</p>
                    <p className="text-black/65 mt-1">Try adjusting your search or filter options.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-black/5 border-b border-black/15 font-heading font-bold text-black tracking-wider uppercase text-[10px]">
                          <th className="py-3 px-4">Application No</th>
                          <th className="py-3 px-4">Student Name</th>
                          <th className="py-3 px-4">Priority Score</th>
                          <th className="py-3 px-4">Contact Info</th>
                          <th className="py-3 px-4">District</th>
                          <th className="py-3 px-4">12th Cutoff</th>
                          <th className="py-3 px-4">Course Preference</th>
                          <th className="py-3 px-4">Family Income</th>
                          <th className="py-3 px-4">Current Phase</th>
                          <th className="py-3 px-4 text-center">Siblings</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/15">
                        {filteredApplications.map((app) => (
                          <tr
                            key={app.id}
                            className="hover:bg-brand/15 transition duration-150 cursor-pointer"
                            onClick={() => handleSelectApplicant(app)}
                          >
                            {/* Application Number */}
                            <td className="py-3.5 px-4 font-mono font-bold text-black whitespace-nowrap">
                              {app.application_number || "MF-2025-001"}
                              <p className="text-[10px] text-black/65 font-primary">
                                {app.created_at ? new Date(app.created_at).toLocaleDateString() : ""}
                              </p>
                            </td>

                            {/* Student Name */}
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-black font-heading text-sm">
                                {app.full_name || "Untitled Applicant"}
                              </p>
                              <p className="text-[11px] text-black/65">
                                {app.gender || "Gender not specified"} • {app.first_graduate ? "First Graduate" : "Non-FG"}{app.seven_point_five_eligible ? " • 7.5% Eligible" : ""}
                              </p>
                            </td>

                            {/* Priority Score & Recommendation */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <span className="px-2 py-0.5 rounded bg-black text-brand font-mono font-bold text-[11px]">
                                  {app.priority_score ?? "—"}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-heading font-bold border ${app.priority_tier === "Strong Recommend"
                                      ? "bg-brand text-black border-brand"
                                      : app.priority_tier === "Good Candidate"
                                        ? "bg-brand/20 text-black border-brand/60"
                                        : app.priority_tier === "Needs Review"
                                          ? "bg-black/5 text-black border-black/20"
                                          : "bg-red-50 text-red-700 border-red-200"
                                    }`}
                                >
                                  {app.priority_tier || "Pending"}
                                </span>
                              </div>
                            </td>

                            {/* Contact Info */}
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-1.5 text-black">
                                <PhoneIcon className="w-3.5 h-3.5 text-black/65" />
                                <span className="font-semibold">{app.mobile_number || "—"}</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-black/65 mt-0.5 text-[11px]">
                                <EnvelopeIcon className="w-3.5 h-3.5 text-black/65" />
                                <span className="truncate max-w-[160px]">{app.email || "—"}</span>
                              </div>
                            </td>

                            {/* District */}
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-black">{app.district || "—"}</p>
                              <p className="text-[10px] text-black/65">{app.pincode || ""}</p>
                            </td>

                            {/* 12th Cutoff */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {(() => {
                                const cutoffVal = app.twelfth_cutoff ?? app.engineering_cutoff ?? app.paramedical_cutoff ?? app.Twelfth_cutoff ?? app.TwelfthCutoff;
                                return cutoffVal !== null && cutoffVal !== undefined && String(cutoffVal).trim() !== "" ? (
                                  <div className="inline-block px-2 py-0.5 bg-brand/15 border border-brand/60 rounded-md font-mono font-bold text-black text-xs">
                                    {cutoffVal}
                                  </div>
                                ) : (
                                  <span className="text-black/65">—</span>
                                );
                              })()}
                              <p className="text-[10px] text-black/65 truncate max-w-[120px]">
                                {app.twelfth_group || app.Twelfth_group || ""}
                              </p>
                            </td>

                            {/* Course Preference */}
                            <td className="py-3.5 px-4">
                              {app.preferred_degree || (Array.isArray(app.preferred_courses) && app.preferred_courses.length > 0) || app.preferred_branch ? (
                                <div>
                                  <span className="inline-flex items-center gap-1 font-semibold text-black">
                                    <AcademicCapIcon className="w-3.5 h-3.5 text-brand shrink-0" />
                                    <span>{app.preferred_degree || (Array.isArray(app.preferred_courses) ? app.preferred_courses[0] : app.preferred_branch)}</span>
                                  </span>
                                  {(app.preferred_branch || (Array.isArray(app.preferred_courses) && app.preferred_courses[0] && app.preferred_courses[0] !== app.preferred_degree)) && (
                                    <p className="text-[10px] text-black/65 truncate max-w-[140px]">
                                      {app.preferred_branch || app.preferred_courses[0]}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-black/65">—</span>
                              )}
                            </td>

                            {/* Family Income */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {app.family_annual_income || app.annual_income ? (
                                <span className="inline-block px-2.5 py-0.5 bg-brand/15 border border-brand/60 rounded-md font-mono font-bold text-black text-[11px]">
                                  {app.family_annual_income || app.annual_income}
                                </span>
                              ) : (
                                <span className="text-black/65">—</span>
                              )}
                            </td>

                            {/* Current Phase Column */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              {(() => {
                                const s = String(app.status || "").toLowerCase();
                                const stage = String(app.current_stage || "").toLowerCase();
                                const raw = `${s} ${stage}`;
                                let line1 = "Submitted";
                                let line2 = "";
                                let style = "bg-black/5 text-black border-black/15";

                                if (s === "selected" || s === "completed" || s === "closed" || raw.includes("admitted")) {
                                  line1 = "Completed";
                                  style = "bg-brand text-black border-brand";
                                } else if (s === "rejected") {
                                  line1 = "Rejected";
                                  style = "bg-red-50 text-red-700 border-red-200";
                                } else if (raw.includes("final_interview") || raw.includes("final interview") || raw.includes("direct")) {
                                  line1 = "Final";
                                  line2 = "Interview";
                                  style = "bg-brand/20 text-black border-brand/60";
                                } else if (raw.includes("video_interview") || raw.includes("video interview") || raw.includes("panel")) {
                                  line1 = "Video";
                                  line2 = "Interview";
                                  style = "bg-brand/20 text-black border-brand/60";
                                } else if (raw.includes("orientation")) {
                                  line1 = "Online";
                                  line2 = "Orientation";
                                  style = "bg-black text-brand border-black";
                                } else if (raw.includes("physical") || raw.includes("home_visit")) {
                                  line1 = "Physical";
                                  line2 = "Verification";
                                  style = s.includes("done")
                                    ? "bg-brand/25 text-black border-brand"
                                    : "bg-brand/15 text-black border-brand/60";
                                } else if (raw.includes("tele")) {
                                  line1 = "Tele";
                                  line2 = "Verification";
                                  style = s.includes("done")
                                    ? "bg-brand/25 text-black border-brand"
                                    : "bg-brand/15 text-black border-brand/60";
                                }

                                return (
                                  <span className={`inline-flex flex-col items-center justify-center px-2.5 py-1 rounded-md text-[10px] font-heading font-bold border leading-tight ${style}`}>
                                    <span>{line1}</span>
                                    {line2 && <span>{line2}</span>}
                                  </span>
                                );
                              })()}
                            </td>

                            {/* Siblings Count + Gender Icons */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              {(() => {
                                const sibList = Array.isArray(app.siblings) ? app.siblings : [];
                                const count = sibList.length > 0
                                  ? sibList.length
                                  : typeof app.siblings_count === "number"
                                    ? app.siblings_count
                                    : (app.sibling_count ? parseInt(app.sibling_count, 10) : 0);
                                const safeCount = Number.isFinite(count) ? count : 0;
                                if (safeCount <= 0) {
                                  return <span className="font-mono text-xs text-black/65">0</span>;
                                }
                                const femaleCount = sibList.filter((s: any) =>
                                  /sister|female|girl|daughter/i.test(`${s?.relationship || ""} ${s?.gender || ""}`)
                                ).length;
                                const maleCount = sibList.filter((s: any) =>
                                  /brother|male|boy|son/i.test(`${s?.relationship || ""} ${s?.gender || ""}`)
                                ).length;

                                return (
                                  <span className="inline-flex items-center justify-center gap-1.5 font-mono text-xs font-bold text-black">
                                    <span>{safeCount}</span>
                                    {femaleCount > 0 && (
                                      <span
                                        title={`${femaleCount} Female sibling${femaleCount > 1 ? "s" : ""}`}
                                        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-black/5 text-black/65 border border-black/15 text-[10px] leading-none"
                                      >
                                        ♀
                                      </span>
                                    )}
                                    {maleCount > 0 && (
                                      <span
                                        title={`${maleCount} Male sibling${maleCount > 1 ? "s" : ""}`}
                                        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-black/5 text-black/65 border border-black/15 text-[10px] leading-none"
                                      >
                                        ♂
                                      </span>
                                    )}
                                    {femaleCount === 0 && maleCount === 0 && (
                                      <UserGroupIcon className="w-3.5 h-3.5 text-black/65" />
                                    )}
                                  </span>
                                );
                              })()}
                            </td>

                            {/* Actions */}
                            <td
                              className="py-3.5 px-4 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSelectApplicant(app)}
                                  className="p-1.5 text-black hover:text-black hover:bg-brand/15 rounded-lg transition cursor-pointer"
                                  title="View full application"
                                >
                                  <EyeIcon className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>

      {/* Admin Sign Out Confirmation Modal */}
      <SignOutModal
        isOpen={isSignOutModalOpen}
        onClose={() => setIsSignOutModalOpen(false)}
        title="Admin Sign Out"
        description="Are you sure you want to sign out of the Maatram Admin Portal?"
      />

      {/* Sync Volunteer Notes Modal (Google Sheets live sync & Excel upload) */}
      {isSyncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-sm border border-black/15 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-black/15">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-brand/15 text-black rounded-md">
                  <ArrowUpTrayIcon className="w-5 h-5 stroke-[2.2]" />
                </span>
                <div>
                  <h3 className="font-heading font-bold text-base text-black">
                    Sync Volunteer Suggestions
                  </h3>
                  <p className="text-xs text-black/65">
                    Pull volunteer verification feedback into the Admin Dashboard
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSyncModalOpen(false);
                  setSyncStatusMsg("");
                }}
                className="p-1 text-black/65 hover:text-black rounded-lg hover:bg-black/5 transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Method 1: Google Sheets Live Link Sync */}
            <div className="p-4 bg-black/5 border border-black/15 rounded-lg space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-black text-white font-bold text-xs flex items-center justify-center">1</span>
                <span className="font-heading font-bold text-xs text-black uppercase tracking-wide">
                  Option A: Live Sync via Google Sheets Link
                </span>
              </div>
              <p className="text-xs text-black leading-relaxed">
                If you uploaded the exported Excel to Google Sheets and shared the link with volunteers, paste the Google Sheet URL below to automatically pull all volunteer comments:
              </p>
              <div className="space-y-2">
                <input
                  type="url"
                  value={googleSheetUrl}
                  onChange={(e) => setGoogleSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/your-sheet-id/edit"
                  className="w-full text-xs p-2.5 bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand text-black font-medium"
                />
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handleGoogleSheetUrlSync}
                  className="w-full py-2 px-3 text-xs font-bold text-black bg-brand hover:brightness-95 rounded-md transition cursor-pointer disabled:opacity-50"
                >
                  {isSyncing ? "Syncing with Google Sheets..." : "Sync from Google Sheet Link"}
                </button>
              </div>
            </div>

            {/* Method 2: Upload Returned Excel File */}
            <div className="p-4 bg-black/5 border border-black/15 rounded-lg space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-black text-white font-bold text-xs flex items-center justify-center">2</span>
                <span className="font-heading font-bold text-xs text-black uppercase tracking-wide">
                  Option B: Upload Volunteer Excel / CSV File
                </span>
              </div>
              <p className="text-xs text-black leading-relaxed">
                If volunteers edited the Excel/CSV file locally and sent it back via WhatsApp, select the file to import their suggestions:
              </p>
              <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-black/15 hover:border-brand bg-white rounded-md cursor-pointer transition">
                <TableCellsIcon className="w-7 h-7 text-black/65 mb-1" />
                <span className="text-xs font-bold text-black">Choose Filled Excel / CSV File</span>
                <span className="text-[10px] text-black/65">.xlsx, .xls, or .csv</span>
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUploadSync}
                  className="hidden"
                />
              </label>
            </div>

            {syncStatusMsg && (
              <p className="text-xs text-center font-bold text-black animate-pulse">
                {syncStatusMsg}
              </p>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsSyncModalOpen(false);
                  setSyncStatusMsg("");
                }}
                className="px-4 py-2 text-xs font-bold text-black hover:bg-black/5 rounded-md transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ASSIGN VOLUNTEER FOR TELEVERIFICATION MODAL ================= */}
      {isAssignVolunteerModalOpen && selectedApplicant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-sm border border-black/15 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-black/15 flex items-center justify-between bg-brand/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-brand/20 border border-brand flex items-center justify-center text-black">
                  <UserPlusIcon className="w-5 h-5 text-black stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-black tracking-wide uppercase">
                    Assign volunteer
                  </h3>
                  <p className="text-xs text-black/65">
                    Choose an event to see its enrolled volunteers. Application phase: {assignVolunteerPhase === "physical" ? "Physical verification" : "Televerification"}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAssignVolunteerModalOpen(false);
                  setSelectedVolunteerId(null);
                }}
                className="p-2 text-black/65 hover:text-black hover:bg-black/5 rounded-md transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-6 space-y-6 flex-1">
              {/* Applicant Context Strip */}
              <div className="p-4 bg-black/5 border border-black/15 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-black/65 block">
                    Target Applicant
                  </span>
                  <span className="font-heading font-bold text-sm text-black">
                    {selectedApplicant.full_name}
                  </span>
                  <span className="font-mono text-xs text-black/65 ml-2">
                    ({selectedApplicant.application_number || "MF-2025-APP"})
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-xs flex-wrap">
                  <span className="px-2.5 py-1 bg-white border border-black/15 rounded-lg font-bold text-black">
                    Cutoff: <span className="text-black font-bold">{selectedApplicant.Twelfth_cutoff || "N/A"}</span>
                  </span>
                  <span className="px-2.5 py-1 bg-white border border-black/15 rounded-lg font-medium text-black">
                    Target: <span className="font-bold">{selectedApplicant.preferred_degree || "Engineering"}</span>
                  </span>
                  <span className="px-2.5 py-1 bg-white border border-black/15 rounded-lg font-medium text-black">
                    District: <span className="font-bold">{selectedApplicant.district || "Tamil Nadu"}</span>
                  </span>
                  {(selectedApplicant.village_town || selectedApplicant.villageTown) && (
                    <span className="px-2.5 py-1 bg-white border border-black/15 rounded-lg font-medium text-black">
                      City/Village: <span className="font-bold">{selectedApplicant.village_town || selectedApplicant.villageTown}</span>
                    </span>
                  )}
                  {selectedApplicant.pincode && (
                    <span className="px-2.5 py-1 bg-white border border-black/15 rounded-lg font-medium text-black">
                      PIN: <span className="font-bold font-mono">{selectedApplicant.pincode}</span>
                    </span>
                  )}
                  <span className="px-2.5 py-1 bg-white border border-black/15 rounded-lg font-medium text-black">
                    Mobile: <span className="font-bold">{selectedApplicant.mobile_number || "N/A"}</span>
                  </span>
                </div>
              </div>

              {/* Volunteer Directory & Selection */}
              <div className="space-y-3">
                <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5">
                  {/* Search Input */}
                  <div className="relative min-w-0 flex-1">
                    <MagnifyingGlassIcon className="w-4 h-4 text-black/65 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={volunteerSearchQuery}
                      onChange={(e) => setVolunteerSearchQuery(e.target.value)}
                      placeholder="Search by name, city/village, district, PIN..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand font-medium"
                    />
                  </div>

                  {/* Near the filter: Event Dropdown + Role Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Event Dropdown */}
                    <div className="flex items-center gap-1.5 bg-black/5 p-1 rounded-md border border-black/15">
                      <span className="flex items-center gap-1 px-2 text-xs font-bold text-black shrink-0">
                        <CalendarDaysIcon className="w-4 h-4 text-black" />
                        <span className="hidden sm:inline">Event:</span>
                      </span>
                      <select
                        value={selectedEventId}
                        aria-label="Event" disabled={isLoadingVolunteers || isAssigningVolunteer}
                        onChange={(e) => { setSelectedEventId(e.target.value); setSelectedVolunteerId(null); }}
                        className="text-xs font-semibold bg-white text-black rounded-lg px-2.5 py-1.5 border border-black/15 focus:outline-none focus:ring-2 focus:ring-brand max-w-[230px] truncate cursor-pointer"
                      >
                        <option value="" disabled>{isLoadingVolunteers ? "Loading events..." : eventsList.length ? "Select an event" : "No events available"}</option>
                        {eventsList.map(ev => <option key={ev.id} value={String(ev.id)}>{ev.title || ev.name}</option>)}
                      </select>
                    </div>

                    {/* Role Filter Tabs */}
                    <div className="inline-flex shrink-0 p-1 bg-black/5 rounded-md border border-black/15 text-xs font-bold text-black">
                      <button
                        type="button"
                        onClick={() => setVolunteerRoleFilter("all")}
                        className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${volunteerRoleFilter === "all" ? "bg-white text-black " : "hover:text-black"
                          }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setVolunteerRoleFilter("alumni")}
                        className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${volunteerRoleFilter === "alumni" ? "bg-white text-black " : "hover:text-black"
                          }`}
                      >
                        Alumni
                      </button>
                      <button
                        type="button"
                        onClick={() => setVolunteerRoleFilter("student")}
                        className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${volunteerRoleFilter === "student" ? "bg-white text-black " : "hover:text-black"
                          }`}
                      >
                        Student
                      </button>
                    </div>
                  </div>
                </div>

                {/* Event Context Strip */}
                {selectedEvent && (
                  <div className="flex items-center justify-between px-3.5 py-1.5 bg-brand/15 border border-brand/60 rounded-md text-xs">
                    <div className="flex items-center gap-1.5 text-black truncate mr-2">
                      <span className="font-bold shrink-0">Selected Event:</span>
                      <span className="font-medium text-black truncate">
                        {selectedEvent.title || selectedEvent.name}
                      </span>
                    </div>
                    <span className="text-black font-bold bg-white px-2 py-0.5 rounded-md border border-brand/60 shrink-0 text-[11px]">
                      {enrolledVolunteers.length} volunteer{enrolledVolunteers.length === 1 ? "" : "s"} enrolled
                    </span>
                  </div>
                )}

                {/* Volunteer Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                  {isLoadingVolunteers ? (
                    <div className="col-span-2 py-12 text-center text-xs font-bold text-black/65">
                      Loading volunteer roster...
                    </div>
                  ) : filteredVolunteers.length === 0 ? (
                    <div className="col-span-2 py-8 px-4 text-center text-xs font-medium text-black/65 bg-brand/15 rounded-md border border-dashed border-brand/60 space-y-2">
                      <p>{rosterError || (!selectedEvent ? "Select an event to view its volunteers." : enrolledVolunteers.length ? (assignVolunteerPhase === "physical" ? `No available physical verification volunteers match district "${selectedApplicant.district || "this applicant"}".` : "No enrolled volunteers match these filters.") : "No volunteers enrolled in this event.")}</p>
                    </div>
                  ) : (
                    filteredVolunteers.map((vol) => {
                      const isSelected = String(selectedVolunteerId) === String(vol.id);
                      const isAlumni = vol.role?.toLowerCase() === "alumni";
                      const match = assignVolunteerPhase === "physical" ? getVolunteerLocationMatch(vol) : null;

                      return (
                        <div
                          key={vol.id}
                          onClick={() => setSelectedVolunteerId(String(vol.id))}
                          className={`p-3.5 rounded-lg border-2 transition cursor-pointer flex flex-col justify-between gap-3 ${isSelected
                            ? "bg-brand/15 border-brand ring-2 ring-brand/30"
                            : "bg-white border-black/15 hover:border-black/15 hover:bg-black/5"
                            }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-9 h-9 rounded-md flex items-center justify-center font-heading font-bold text-xs ${isAlumni
                                  ? "bg-brand/15 text-black border border-brand/60"
                                  : "bg-brand/15 text-black border border-brand/60"
                                  }`}
                              >
                                {vol.name?.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-heading font-bold text-xs text-black">
                                    {vol.name}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isAlumni
                                      ? "bg-brand/15 text-black border border-brand/60"
                                      : "bg-brand/15 text-black border border-brand/60"
                                      }`}
                                  >
                                    {isAlumni ? "Alumni" : "Student"}
                                  </span>
                                </div>
                                <p className="text-[11px] text-black/65 truncate max-w-[200px]">
                                  {isAlumni
                                    ? `${vol.designation || "Alumni"} • ${vol.company || "Maatram Alumni"}`
                                    : `${vol.department || "Scholar"} • ${vol.college || ""}`}
                                </p>
                              </div>
                            </div>

                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition shrink-0 ${isSelected
                                ? "border-brand bg-brand text-black"
                                : "border-black/15 bg-white"
                                }`}
                            >
                              {isSelected && <span className="block w-2 h-2 rounded-full bg-white" />}
                            </div>
                          </div>

                          <div className="space-y-1.5 border-t border-black/15 pt-2">
                            {assignVolunteerPhase === "physical" && match && (
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                                <span
                                  className={`font-bold px-2 py-0.5 rounded-md border ${match.tone === "exact"
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                    : match.tone === "district"
                                      ? "bg-brand/20 text-black border-brand"
                                      : match.tone === "available"
                                        ? "bg-black/5 text-black border-black/15"
                                        : "bg-rose-50 text-rose-700 border-rose-200"
                                    }`}
                                >
                                  {match.label}
                                </span>
                                {(vol.base_district || vol.covered_locations) && (
                                  <span className="text-black/70 font-medium truncate max-w-[180px]" title={`${vol.base_district || ""} ${vol.covered_locations || ""}`}>
                                    {vol.base_district}{vol.covered_locations ? ` (${vol.covered_locations})` : ""}
                                  </span>
                                )}
                              </div>
                            )}
                            {assignVolunteerPhase === "physical" && (vol.available_days || vol.available_time_slot) && (
                              <div className="text-[10px] text-black/65 font-medium">
                                Availability: <span className="text-black font-semibold">{vol.available_days || "Weekends"}</span>
                                {vol.available_time_slot ? ` • ${vol.available_time_slot}` : ""}
                              </div>
                            )}
                            <div className="flex items-center justify-between text-[11px] text-black/65">
                              <span className="flex items-center gap-1">
                                <PhoneIcon className="w-3 h-3 text-black/65" />
                                {vol.phone || "Phone verified"}
                              </span>
                              <span className="text-black font-bold bg-brand/15 px-2 py-0.5 rounded-md border border-brand/60">
                                {vol.assigned_count || 0} Assigned
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-black/15 bg-black/5 flex items-center justify-between gap-4">
              <div className="text-xs">
                {filteredVolunteers.some(v => v.id === selectedVolunteerId) ? (
                  <span className="text-black">
                    Ready to assign to:{" "}
                    <span className="font-bold text-black">
                      {
                        filteredVolunteers.find(
                          (v) => String(v.id) === String(selectedVolunteerId)
                        )?.name
                      }
                    </span>
                  </span>
                ) : (
                  <span className="text-black/65 italic">Select a volunteer from the list above</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAssignVolunteerModalOpen(false);
                    setSelectedVolunteerId(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!filteredVolunteers.some(v => v.id === selectedVolunteerId) || isAssigningVolunteer}
                  onClick={handleAssignVolunteer}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand disabled:opacity-50 disabled:cursor-not-allowed text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
                >
                  {isAssigningVolunteer ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      <span>Assigning...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircleIcon className="w-4 h-4 text-black stroke-[2.5]" />
                      <span>Confirm Assignment</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {interviewLocation !== null && selectedApplicant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form role="dialog" aria-modal="true" aria-labelledby="direct-interview-heading"
            className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-sm"
            onSubmit={e => { e.preventDefault(); if (interviewLocation.trim() && !isAdvancingPhase) void advancePhase(interviewLocation.trim()); }}>
            <h2 id="direct-interview-heading" className="text-lg font-bold text-black">Move to direct interview</h2>
            <label className="block text-sm font-semibold text-black">
              Interview location
              <textarea autoFocus required rows={3} value={interviewLocation} disabled={isAdvancingPhase}
                onChange={e => setInterviewLocation(e.target.value)} placeholder="Venue name and address"
                className="mt-2 block w-full rounded-lg border border-black/15 p-3 text-sm" />
            </label>
            <div className="flex justify-end gap-3">
              <button type="button" disabled={isAdvancingPhase} onClick={() => setInterviewLocation(null)}>Cancel</button>
              <button type="submit" disabled={isAdvancingPhase || !interviewLocation.trim()} className="rounded-lg bg-black px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {isAdvancingPhase ? "Saving..." : "Confirm direct interview"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= CLOSE APPLICATION & FINAL ADMISSION MODAL ================= */}
      {isCloseAdmitModalOpen && selectedApplicant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-admit-heading"
            onSubmit={handleCloseAndAdmitSubmit}
            className="bg-white rounded-xl shadow-sm border border-black/15 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="p-5 border-b border-black/15 flex items-center justify-between bg-brand/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-black text-white flex items-center justify-center">
                  <CheckBadgeIcon className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <h3 id="close-admit-heading" className="font-heading font-bold text-base text-black tracking-wide uppercase">
                    Close Application &amp; Confirm Admission
                  </h3>
                  <p className="text-xs text-black/75 font-semibold">
                    {selectedApplicant.full_name} ({selectedApplicant.application_number || "Applicant"})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isClosingApplication}
                onClick={() => setIsCloseAdmitModalOpen(false)}
                className="p-2 text-black/65 hover:text-black hover:bg-black/5 rounded-md transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="rounded-lg border border-brand/50 bg-brand/10 p-3 text-xs text-black">
                Closing this application records the student&apos;s final college allotment, uploads the admission document to AWS S3, and unlocks their access to the <strong>Student &amp; Alumni Platform</strong>.
              </div>

              {admitError && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800">
                  {admitError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-black">
                  College Name *
                  <input
                    type="text"
                    required
                    value={admitForm.collegeName}
                    onChange={(e) => setAdmitForm((p) => ({ ...p, collegeName: e.target.value }))}
                    placeholder="e.g. Sri Venkateswara College of Engineering"
                    className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm font-normal text-black"
                  />
                </label>

                <label className="block text-xs font-bold uppercase tracking-wider text-black">
                  Department / Branch *
                  <input
                    type="text"
                    required
                    value={admitForm.department}
                    onChange={(e) => setAdmitForm((p) => ({ ...p, department: e.target.value }))}
                    placeholder="e.g. B.E. Computer Science & Engineering"
                    className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm font-normal text-black"
                  />
                </label>

                <label className="block text-xs font-bold uppercase tracking-wider text-black">
                  College Location *
                  <input
                    type="text"
                    required
                    value={admitForm.collegeLocation}
                    onChange={(e) => setAdmitForm((p) => ({ ...p, collegeLocation: e.target.value }))}
                    placeholder="e.g. Sriperumbudur, Chennai"
                    className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm font-normal text-black"
                  />
                </label>

                <label className="block text-xs font-bold uppercase tracking-wider text-black">
                  Current Year / Batch
                  <input
                    type="text"
                    value={admitForm.currentYear}
                    onChange={(e) => setAdmitForm((p) => ({ ...p, currentYear: e.target.value }))}
                    placeholder="e.g. 1st Year"
                    className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm font-normal text-black"
                  />
                </label>
              </div>

              <label className="block text-xs font-bold uppercase tracking-wider text-black">
                Admission / Allotment Document *
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={handleAdmissionDocUpload}
                  className="mt-1.5 block w-full text-xs text-black file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-black file:text-white hover:file:bg-black/85 cursor-pointer"
                />
                {admitForm.admissionDocumentName && (
                  <span className="mt-1.5 inline-block text-xs font-semibold text-green-700">
                    Selected: {admitForm.admissionDocumentName}
                  </span>
                )}
              </label>

              <label className="block text-xs font-bold uppercase tracking-wider text-black">
                Closing Remarks (Optional)
                <textarea
                  rows={2}
                  value={admitForm.closingRemarks}
                  onChange={(e) => setAdmitForm((p) => ({ ...p, closingRemarks: e.target.value }))}
                  placeholder="Any final interview or scholarship notes..."
                  className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm font-normal text-black"
                />
              </label>
            </div>

            <div className="p-5 border-t border-black/15 bg-black/5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isClosingApplication}
                onClick={() => setIsCloseAdmitModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isClosingApplication}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-black hover:bg-black/90 disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition cursor-pointer"
              >
                {isClosingApplication ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Uploading &amp; Closing...</span>
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="w-4 h-4 text-white stroke-[2.5]" />
                    <span>Close Application &amp; Confirm Admission</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= REJECT APPLICATION CONFIRMATION MODAL ================= */}
      {isRejectModalOpen && selectedApplicant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-sm border border-black/15 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-black/15 flex items-center justify-between bg-brand/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-brand/15 border border-brand/60 flex items-center justify-center text-black">
                  <XCircleIcon className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-black tracking-wide uppercase">
                    Reject Application
                  </h3>
                  <p className="text-xs text-black font-semibold">
                    Action will close this application in the pipeline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsRejectModalOpen(false);
                  setRejectionReason("");
                }}
                className="p-2 text-black/65 hover:text-black hover:bg-black/5 rounded-md transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              <p className="text-sm text-black leading-relaxed">
                Are you sure you want to reject the application for{" "}
                <strong className="text-black font-bold">{selectedApplicant.full_name}</strong>{" "}
                <span className="font-mono text-black/65">({selectedApplicant.application_number || "MF-2025-APP"})</span>?
              </p>
              <p className="text-xs text-black mt-2 font-semibold">
                This will update the selection pipeline status to REJECTED.
              </p>
            </div>

            <div className="p-5 border-t border-black/15 bg-black/5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsRejectModalOpen(false);
                  setRejectionReason("");
                }}
                className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={handleConfirmReject}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-black hover:bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition hover:shadow-sm cursor-pointer"
              >
                {isRejecting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Rejecting...</span>
                  </>
                ) : (
                  <>
                    <XCircleIcon className="w-4 h-4 text-white stroke-[2.5]" />
                    <span>Reject</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SCHEDULE ONLINE ORIENTATION MODAL ================= */}
      {isOrientationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="orientation-modal-heading"
            onSubmit={handleScheduleOrientation}
            className="bg-white rounded-xl shadow-sm border border-black/15 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="p-5 border-b border-black/15 flex items-center justify-between bg-brand/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-black text-white flex items-center justify-center">
                  <CalendarDaysIcon className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <h3 id="orientation-modal-heading" className="font-heading font-bold text-base text-black tracking-wide uppercase">
                    Schedule Online Orientation
                  </h3>
                  <p className="text-xs text-black/75 font-semibold">
                    {orientationForm.applicationIds.length} applicant(s) selected • Auto-advances to Phase 3 after end time
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSchedulingOrientation}
                onClick={() => setIsOrientationModalOpen(false)}
                className="p-2 text-black/65 hover:text-black hover:bg-black/5 rounded-md transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {orientationError && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800">
                  {orientationError}
                </div>
              )}

              <label className="block text-xs font-bold uppercase tracking-wider text-black">
                Orientation Date *
                <input
                  type="date"
                  required
                  value={orientationForm.date}
                  onChange={(e) => setOrientationForm((p) => ({ ...p, date: e.target.value }))}
                  className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm text-black"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-black">
                  Start Time *
                  <input
                    type="time"
                    required
                    value={orientationForm.startTime}
                    onChange={(e) => setOrientationForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm text-black"
                  />
                </label>
                <label className="block text-xs font-bold uppercase tracking-wider text-black">
                  End Time (Auto-Advance) *
                  <input
                    type="time"
                    required
                    value={orientationForm.endTime}
                    onChange={(e) => setOrientationForm((p) => ({ ...p, endTime: e.target.value }))}
                    className="mt-1.5 block w-full rounded-lg border border-black/20 px-3 py-2 text-sm text-black"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-black">
                    Google Meet Link (Auto-Generated via Google API)
                  </label>
                  <button
                    type="button"
                    disabled={isGeneratingOrientationLink}
                    onClick={() => void generateOrientationLinkNow(orientationForm.date, orientationForm.startTime, orientationForm.endTime)}
                    className="text-[11px] font-bold text-black underline hover:no-underline disabled:opacity-50 cursor-pointer"
                  >
                    {isGeneratingOrientationLink ? "Generating..." : "Regenerate Link"}
                  </button>
                </div>
                <input
                  type="url"
                  value={orientationForm.meetLink}
                  onChange={(e) => setOrientationForm((p) => ({ ...p, meetLink: e.target.value }))}
                  placeholder={isGeneratingOrientationLink ? "Generating Google Meet link..." : "https://meet.google.com/..."}
                  className="block w-full rounded-lg border border-black/20 px-3 py-2 text-sm text-black"
                />
              </div>
            </div>

            <div className="p-5 border-t border-black/15 bg-black/5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSchedulingOrientation}
                onClick={() => setIsOrientationModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSchedulingOrientation}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition cursor-pointer"
              >
                {isSchedulingOrientation ? "Scheduling..." : "Confirm Orientation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= ASSIGN PHASE 3 PANELISTS MODAL ================= */}
      {isAssignPanelModalOpen && selectedApplicant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-sm border border-black/15 w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-black/15 flex items-center justify-between bg-brand/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-black text-white flex items-center justify-center">
                  <UserGroupIcon className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-black tracking-wide uppercase">
                    Assign Phase 3 Panelists
                  </h3>
                  <p className="text-xs text-black/75 font-semibold">
                    Select 1 Sub-Admin and 2 Alumni for {selectedApplicant.full_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isAssigningPanelists}
                onClick={() => setIsAssignPanelModalOpen(false)}
                className="p-2 text-black/65 hover:text-black hover:bg-black/5 rounded-md transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {panelAssignError && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800">
                  {panelAssignError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-black mb-1.5">
                  1. Select Sub-Admin (Excludes Super Admins) *
                </label>
                <select
                  value={selectedSubAdminEmail}
                  onChange={(e) => setSelectedSubAdminEmail(e.target.value)}
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-xs font-semibold text-black"
                >
                  <option value="">-- Choose 1 Sub-Admin --</option>
                  {panelSubAdmins.map((adm) => (
                    <option key={adm.id || adm.email} value={adm.email}>
                      {adm.name} ({adm.email})
                    </option>
                  ))}
                </select>
                {panelSubAdmins.length === 0 && (
                  <p className="mt-1 text-[11px] text-amber-700 font-medium">
                    No Sub-Admins found. Add an Admin (non-Super Admin) in Admin Settings.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-black mb-1.5">
                  2. Filter Alumni by Event (Optional)
                </label>
                <select
                  value={panelEventId}
                  onChange={(e) => {
                    setPanelEventId(e.target.value);
                    setSelectedPanelAlumni([]);
                  }}
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-xs font-semibold text-black"
                >
                  <option value="">-- All Registered Alumni Volunteers --</option>
                  {eventsList
                    .filter((ev) => ev.volunteer_audience !== "student")
                    .map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} ({ev.volunteer_audience === "alumni" ? "Only Alumni" : "All"})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-black">
                    3. Select 2 Alumni Panelists ({selectedPanelAlumni.length}/2 selected) *
                  </span>
                </div>
                {panelAlumniCandidates.length === 0 ? (
                  <p className="text-xs text-black/65 p-4 border border-black/15 rounded-lg text-center">
                    No alumni volunteers found for this selection.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                    {panelAlumniCandidates.map((vol) => {
                      const clean = String(vol.email || "").trim().toLowerCase();
                      const isSelected = selectedPanelAlumni.includes(clean);
                      return (
                        <button
                          key={vol.id || clean}
                          type="button"
                          onClick={() => togglePanelAlumni(clean)}
                          className={`text-left p-3 rounded-lg border transition cursor-pointer ${isSelected
                            ? "border-black bg-brand/20"
                            : "border-black/15 bg-white hover:bg-black/5"
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-black truncate">{vol.name || clean}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isSelected ? "bg-black text-white" : "bg-black/10 text-black"}`}>
                              {isSelected ? "Selected" : "Select"}
                            </span>
                          </div>
                          <p className="text-[11px] text-black/65 truncate mt-0.5">{vol.email}</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="p-5 border-t border-black/15 bg-black/5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isAssigningPanelists}
                onClick={() => setIsAssignPanelModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isAssigningPanelists || !selectedSubAdminEmail || selectedPanelAlumni.length !== 2}
                onClick={handleAssignPanelists}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-black disabled:opacity-50 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-md transition cursor-pointer"
              >
                {isAssigningPanelists ? "Assigning..." : "Confirm 3-Member Panel"}
              </button>
            </div>
          </div>
        </div>
      )}

      <RequestDistrictVolunteerModal
        isOpen={isRequestDistrictModalOpen}
        onClose={() => setIsRequestDistrictModalOpen(false)}
        defaultDistrict={selectedApplicant?.district || ""}
        applicantId={selectedApplicant?.id}
        applicantName={selectedApplicant?.full_name}
        applicantVillage={selectedApplicant?.village_town || selectedApplicant?.villageTown || ""}
      />

      {previewImage && <UploadPreview key={previewImage.url} {...previewImage} onClose={() => setPreviewImage(null)} />}
    </div>
  );
}
