"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  XMarkIcon,
  MapPinIcon,
  MagnifyingGlassIcon,
  EnvelopeIcon,
  CheckCircleIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { adminApi } from "@/lib/api";

interface DirectoryMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "student" | "alumni";
  district: string;
  detail: string;
}

interface RequestDistrictVolunteerModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDistrict?: string;
  applicantId?: string;
  applicantName?: string;
  applicantVillage?: string;
}

const TAMIL_NADU_DISTRICTS = [
  "Ariyalur",
  "Chengalpattu",
  "Chennai",
  "Coimbatore",
  "Cuddalore",
  "Dharmapuri",
  "Dindigul",
  "Erode",
  "Kallakurichi",
  "Kanchipuram",
  "Kanyakumari",
  "Karur",
  "Krishnagiri",
  "Madurai",
  "Mayiladuthurai",
  "Nagapattinam",
  "Namakkal",
  "Nilgiris",
  "Perambalur",
  "Pudukkottai",
  "Ramanathapuram",
  "Ranipet",
  "Salem",
  "Sivagangai",
  "Tenkasi",
  "Thanjavur",
  "Theni",
  "Thoothukudi",
  "Tiruchirappalli",
  "Tirunelveli",
  "Tirupathur",
  "Tiruppur",
  "Tiruvallur",
  "Tiruvannamalai",
  "Tiruvarur",
  "Vellore",
  "Viluppuram",
  "Virudhunagar",
];

function normalizeDistrictName(raw: unknown): string {
  return String(raw || "")
    .split(",")[0]
    .trim();
}

export default function RequestDistrictVolunteerModal({
  isOpen,
  onClose,
  defaultDistrict = "",
  applicantId,
  applicantName,
  applicantVillage,
}: RequestDistrictVolunteerModalProps) {
  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState(defaultDistrict);
  const [roleFilter, setRoleFilter] = useState<"all" | "student" | "alumni">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set());
  const [customMessage, setCustomMessage] = useState("");
  const [sendEmail, setSendEmail] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedDistrict(defaultDistrict || "");
    setRoleFilter("all");
    setSearchQuery("");
    setSendEmail(false);
    setSendResult(null);
    setCustomMessage(
      defaultDistrict
        ? `We need a physical verification volunteer in ${applicantVillage ? `${applicantVillage}, ` : ""}${defaultDistrict}. Please enroll in the Physical Verification drive if you are available.`
        : ""
    );

    let active = true;
    setIsLoading(true);
    setLoadError("");

    Promise.all([
      adminApi.getStudents().catch(() => null),
      adminApi.getAlumni().catch(() => null),
    ])
      .then(([studentsRes, alumniRes]) => {
        if (!active) return;
        const combined: DirectoryMember[] = [];
        const seenEmails = new Set<string>();

        if (studentsRes?.success && Array.isArray(studentsRes.data)) {
          for (const s of studentsRes.data) {
            const email = String(s.email || "").trim().toLowerCase();
            if (!email || seenEmails.has(email)) continue;
            seenEmails.add(email);
            const dist = normalizeDistrictName(s.district);
            combined.push({
              id: String(s.id || email),
              name: s.full_name || s.name || email,
              email,
              phone: s.phone || "",
              role: "student",
              district: dist,
              detail: [s.college, s.degree, s.year].filter(Boolean).join(" • "),
            });
          }
        }

        if (alumniRes?.success && Array.isArray(alumniRes.data)) {
          for (const a of alumniRes.data) {
            const email = String(a.email || "").trim().toLowerCase();
            if (!email || seenEmails.has(email)) continue;
            seenEmails.add(email);
            const dist = normalizeDistrictName(
              a.district ||
                a.metadata?.district ||
                a.metadata?.volunteer_data?.base_district ||
                a.current_city
            );
            combined.push({
              id: String(a.id || email),
              name: a.full_name || a.name || email,
              email,
              phone: a.phone || a.whatsapp || "",
              role: "alumni",
              district: dist,
              detail: [a.designation, a.company, a.grad_college].filter(Boolean).join(" • "),
            });
          }
        }

        setMembers(combined);
      })
      .catch(() => {
        if (active) setLoadError("Could not load student and alumni directory.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, defaultDistrict, applicantVillage]);

  const availableDistricts = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of TAMIL_NADU_DISTRICTS) {
      map.set(d.toLowerCase(), d);
    }
    for (const m of members) {
      if (m.district) {
        const key = m.district.toLowerCase();
        if (!map.has(key)) map.set(key, m.district);
      }
    }
    if (defaultDistrict.trim()) {
      const key = defaultDistrict.trim().toLowerCase();
      if (!map.has(key)) map.set(key, defaultDistrict.trim());
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [members, defaultDistrict]);

  const districtMembers = useMemo(() => {
    const target = selectedDistrict.trim().toLowerCase();
    if (!target) return [];
    let list = members.filter((m) => {
      const dist = m.district.toLowerCase();
      return dist && (dist === target || dist.includes(target) || target.includes(dist));
    });
    if (roleFilter !== "all") {
      list = list.filter((m) => m.role === roleFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.detail.toLowerCase().includes(q) ||
          m.phone.includes(q)
      );
    }
    return list;
  }, [members, selectedDistrict, roleFilter, searchQuery]);

  // Auto-select all matched members when district changes
  useEffect(() => {
    if (!selectedDistrict.trim()) {
      setSelectedEmails(new Set());
      return;
    }
    setSelectedEmails(new Set(districtMembers.map((m) => m.email)));
  }, [selectedDistrict, members]);

  if (!isOpen) return null;

  const allSelected =
    districtMembers.length > 0 && districtMembers.every((m) => selectedEmails.has(m.email));

  const toggleAll = () => {
    if (allSelected) {
      setSelectedEmails(new Set());
    } else {
      setSelectedEmails(new Set(districtMembers.map((m) => m.email)));
    }
  };

  const toggleMember = (email: string) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDistrict.trim()) return;
    const recipients = districtMembers
      .filter((m) => selectedEmails.has(m.email))
      .map((m) => ({ email: m.email, name: m.name, role: m.role }));

    if (recipients.length === 0) return;

    setIsSending(true);
    setSendResult(null);
    try {
      const res = await adminApi.requestDistrictVolunteers({
        district: selectedDistrict.trim(),
        applicantId,
        applicantName,
        applicantVillage,
        message: customMessage.trim(),
        sendEmail,
        recipients,
      });
      if (res.success) {
        setSendResult({
          type: "success",
          text:
            res.message ||
            `Volunteer request sent to ${recipients.length} member(s) in ${selectedDistrict}.`,
        });
      } else {
        setSendResult({
          type: "error",
          text: res.message || "Failed to send district volunteer request.",
        });
      }
    } catch (err: any) {
      setSendResult({
        type: "error",
        text: err?.message || "Server error sending district volunteer request.",
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-sm border border-black/15 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-black/15 flex items-center justify-between bg-brand/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand/20 border border-brand flex items-center justify-center text-black shrink-0">
              <UserGroupIcon className="w-5 h-5 text-black stroke-[2.2]" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-black uppercase tracking-wide">
                Request District Physical Volunteers
              </h3>
              <p className="text-xs text-black/65">
                No physical volunteer was found in this district. Select a district to notify its students &amp; alumni.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-black/65 hover:text-black hover:bg-black/5 rounded-md transition cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSendRequest} className="flex flex-col flex-1 overflow-hidden min-h-0">
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
            {applicantName && (
              <div className="p-3.5 bg-black/5 border border-black/15 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Applicant needing visit: <strong className="text-black">{applicantName}</strong>
                </span>
                <span className="font-semibold text-black">
                  Location: {[applicantVillage, defaultDistrict].filter(Boolean).join(", ") || "Not specified"}
                </span>
              </div>
            )}

            {/* District Selector + Role Filter + Search */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-heading font-bold text-black mb-1">
                  Select District
                </label>
                <div className="relative">
                  <MapPinIcon className="w-4 h-4 text-black/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedDistrict}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSelectedDistrict(next);
                      setSendResult(null);
                      if (next) {
                        setCustomMessage(
                          `We need a physical verification volunteer in ${next}. Please enroll in the Physical Verification drive if you are available.`
                        );
                      }
                    }}
                    className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer"
                  >
                    <option value="">-- Choose a District --</option>
                    {availableDistricts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-heading font-bold text-black mb-1">
                  Search Members
                </label>
                <div className="relative">
                  <MagnifyingGlassIcon className="w-4 h-4 text-black/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Name, email, college..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-heading font-bold text-black mb-1">
                  Member Type
                </label>
                <div className="inline-flex w-full p-1 bg-black/5 rounded-md border border-black/15 text-xs font-bold text-black">
                  {(["all", "student", "alumni"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`flex-1 py-1 rounded text-[11px] capitalize transition cursor-pointer ${
                        roleFilter === r ? "bg-white text-black" : "text-black/65 hover:text-black"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* District Members List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-heading font-bold text-black">
                  {selectedDistrict
                    ? `Students & Alumni in ${selectedDistrict} (${districtMembers.length})`
                    : "Select a district above to view its students & alumni"}
                </span>
                {districtMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs font-bold text-black underline cursor-pointer"
                  >
                    {allSelected ? "Deselect All" : "Select All"}
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto border border-black/15 rounded-lg divide-y divide-black/10 bg-white">
                {isLoading ? (
                  <div className="p-8 text-center text-xs font-semibold text-black/65">
                    Loading student and alumni directory...
                  </div>
                ) : loadError ? (
                  <div className="p-6 text-center text-xs font-semibold text-rose-700">{loadError}</div>
                ) : !selectedDistrict ? (
                  <div className="p-8 text-center text-xs text-black/65">
                    Choose a district from the dropdown to list students and alumni in that district.
                  </div>
                ) : districtMembers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-black/65">
                    No students or alumni found in <strong>{selectedDistrict}</strong>.
                  </div>
                ) : (
                  districtMembers.map((member) => {
                    const checked = selectedEmails.has(member.email);
                    return (
                      <label
                        key={member.email}
                        className={`flex items-center justify-between gap-3 p-3 cursor-pointer transition ${
                          checked ? "bg-brand/10" : "hover:bg-black/5"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMember(member.email)}
                            className="w-4 h-4 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-heading font-bold text-xs text-black">{member.name}</span>
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-brand/15 border border-brand/60 text-black">
                                {member.role}
                              </span>
                              <span className="text-[10px] font-semibold text-black/65">{member.district}</span>
                            </div>
                            <p className="text-[11px] text-black/65 truncate">
                              {member.email}
                              {member.detail ? ` • ${member.detail}` : ""}
                            </p>
                          </div>
                        </div>
                        {member.phone && (
                          <span className="text-[11px] font-mono text-black/65 shrink-0">{member.phone}</span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {/* Request Message */}
            <div>
              <label className="block text-[11px] font-heading font-bold text-black mb-1">
                Request Note to Selected Members
              </label>
              <textarea
                rows={2}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Add any visit urgency or location instructions..."
                className="w-full px-3 py-2 text-xs bg-white border border-black/15 rounded-md focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>

            {/* Email Notification Toggle */}
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-black/5 border border-black/15 cursor-pointer">
              <div>
                <span className="text-xs font-heading font-bold text-black block">
                  Also Send Email Notification
                </span>
                <span className="text-[11px] text-black/65">
                  {sendEmail
                    ? "ON: Selected members will receive both an email and an in-portal request in their Volunteer login."
                    : "OFF: No email will be sent. The request will appear directly inside the selected members' Volunteer login."}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sendEmail}
                onClick={() => setSendEmail((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition cursor-pointer ${
                  sendEmail ? "bg-brand border-brand" : "bg-black/15 border-black/20"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                    sendEmail ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </label>

            {sendResult && (
              <div
                className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                  sendResult.type === "success"
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                    : "bg-rose-50 border-rose-300 text-rose-800"
                }`}
              >
                <CheckCircleIcon className="w-4 h-4 shrink-0" />
                <span>{sendResult.text}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-5 border-t border-black/15 bg-black/5 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs text-black/65">
              {selectedEmails.size} recipient{selectedEmails.size === 1 ? "" : "s"} selected
              {selectedDistrict ? ` in ${selectedDistrict}` : ""}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-black hover:bg-black/10 rounded-md transition cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isSending || !selectedDistrict || selectedEmails.size === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-brand hover:brightness-95 text-black font-heading font-bold text-xs uppercase tracking-wider rounded-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <EnvelopeIcon className="w-4 h-4 stroke-[2.2]" />
                <span>
                  {isSending
                    ? "Sending..."
                    : `Send Request (${selectedEmails.size})`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
