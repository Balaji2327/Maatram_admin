"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AcademicCapIcon,
  BuildingLibraryIcon,
  MagnifyingGlassIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { adminApi, getAdminCachedData, getAdminToken, setAdminCachedData } from "../../lib/api";
import AdminSidebar from "../../components/AdminSidebar";
import SignOutModal from "../../components/SignOutModal";

const YEAR_OPTIONS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];

export default function AdminAnchorsScreen() {
  const router = useRouter();
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<"assigned" | "requests">("assigned");
  const [students, setStudents] = useState<any[]>([]);
  const [anchorRequests, setAnchorRequests] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [yearFilter, setYearFilter] = useState("All");
  const [assignCollegeMap, setAssignCollegeMap] = useState<Record<string, string>>({});
  const [assignYearMap, setAssignYearMap] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState("");

  useEffect(() => {
    const cached = getAdminCachedData<any[]>("students");
    if (cached) setStudents(cached);
    if (!getAdminToken()) {
      router.replace("/admin/login");
    }
  }, [router]);

  const fetchAll = async () => {
    try {
      const [studRes, anchorRes] = await Promise.all([
        adminApi.getStudents(),
        adminApi.getAnchorRequests(),
      ]);
      if (studRes?.success && Array.isArray(studRes.data)) {
        setStudents(studRes.data);
        setAdminCachedData("students", studRes.data);
      }
      if (anchorRes?.success && anchorRes.data) {
        setAnchorRequests(anchorRes.data.requests || []);
      }
    } catch (err) {
      console.error("Error loading anchor management data:", err);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const collegeList = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      const col = String(s.college || "").trim();
      if (!col) return;
      counts.set(col, (counts.get(col) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students]);

  const assignedAnchors = useMemo(() => {
    return anchorRequests
      .filter((r) => r.status === "assigned" && r.assigned_college)
      .filter((r) => {
        if (yearFilter !== "All" && (r.assigned_year || "All Years") !== yearFilter) return false;
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          r.alumni_name?.toLowerCase().includes(q) ||
          r.alumni_email?.toLowerCase().includes(q) ||
          r.assigned_college?.toLowerCase().includes(q) ||
          r.assigned_year?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        String(a.assigned_college || "").localeCompare(String(b.assigned_college || "")) ||
        String(a.assigned_year || "").localeCompare(String(b.assigned_year || ""))
      );
  }, [anchorRequests, searchTerm, yearFilter]);

  const handleAssign = async (reqId: string, collegeName: string, yearName: string) => {
    if (!collegeName.trim()) {
      setToastMessage("Please select a college to assign.");
      setTimeout(() => setToastMessage(""), 3000);
      return;
    }
    setAssigningId(reqId);
    try {
      const res = await adminApi.assignAnchorCollege(reqId, {
        assigned_college: collegeName.trim(),
        assigned_year: yearName || "All Years",
        action: "assign",
      });
      if (res.success) {
        setToastMessage(`Assigned ${collegeName.trim()} (${yearName || "All Years"}) to anchor.`);
        setTimeout(() => setToastMessage(""), 3500);
        await fetchAll();
      } else {
        setToastMessage(res.message || "Failed to assign anchor.");
      }
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-black font-primary flex">
      <AdminSidebar activeTab="anchors" onSignOutClick={() => setIsSignOutModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 bg-white">
        <main className="w-full px-4 sm:px-6 lg:px-10 py-8 space-y-8 flex-1">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-heading font-bold text-2xl sm:text-3xl text-black tracking-tight">
                College Anchors Directory
              </h1>
              <p className="font-primary text-xs sm:text-sm text-black/70 mt-1">
                View all assigned college & year-wise anchors and assign pending anchor requests.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-xs font-heading font-bold">
              <button
                type="button"
                onClick={() => setActiveSubTab("assigned")}
                className={`px-3.5 py-2 rounded-lg border transition cursor-pointer ${
                  activeSubTab === "assigned"
                    ? "bg-brand text-black border-brand"
                    : "bg-white text-black border-black/15 hover:bg-black/5"
                }`}
              >
                Assigned Anchors ({assignedAnchors.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab("requests")}
                className={`px-3.5 py-2 rounded-lg border transition cursor-pointer flex items-center gap-1.5 ${
                  activeSubTab === "requests"
                    ? "bg-brand text-black border-brand"
                    : "bg-white text-black border-black/15 hover:bg-black/5"
                }`}
              >
                <span>Anchor Requests</span>
                <span className="px-1.5 py-0.5 rounded-full bg-black text-brand text-[10px] font-mono">
                  {anchorRequests.filter((r) => r.status === "pending").length}
                </span>
              </button>
            </div>
          </div>

          {toastMessage && (
            <div className="p-3 rounded-lg bg-brand/15 border border-brand text-xs font-bold text-black">
              {toastMessage}
            </div>
          )}

          {/* 1. ALL ASSIGNED COLLEGE & YEAR ANCHORS TABLE */}
          {activeSubTab === "assigned" ? (
          <section className="bg-white border border-black/15 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-black/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-heading font-bold text-base text-black flex items-center gap-2">
                  <BuildingLibraryIcon className="w-5 h-5 text-brand" />
                  <span>All College & Year-Wise Anchors</span>
                </h2>
                <p className="text-xs text-black/65 mt-0.5">
                  Each college can have separate anchors per student year (e.g., 1st Year, 2nd Year).
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-64">
                  <MagnifyingGlassIcon className="w-4 h-4 text-black/65 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search college, year, or anchor..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-black/15 bg-black/5 text-black focus:outline-none focus:border-brand focus:bg-white"
                  />
                </div>
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="bg-black/5 border border-black/15 rounded-md px-3 py-2 text-xs font-semibold text-black"
                >
                  <option value="All">All Years</option>
                  {YEAR_OPTIONS.map((yr) => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/15 text-black/65 font-heading text-[11px] uppercase tracking-wider bg-black/5">
                    <th className="py-3.5 px-5">College Name</th>
                    <th className="py-3.5 px-4">Student Year</th>
                    <th className="py-3.5 px-4">Anchor Name</th>
                    <th className="py-3.5 px-4">Assigned Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10 font-medium">
                  {assignedAnchors.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-black/65">
                        <AcademicCapIcon className="w-9 h-9 mx-auto mb-2 stroke-1" />
                        <p className="text-sm font-semibold text-black">No Assigned Anchors Found</p>
                        <p className="text-xs text-black/65 mt-0.5">
                          Assign a college and student year to an Alumni Anchor request below.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    assignedAnchors.map((a) => (
                      <tr key={a.id} className="hover:bg-brand/10 transition">
                        <td className="py-3.5 px-5 font-heading font-bold text-black">{a.assigned_college}</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-1 rounded-full bg-brand text-black font-heading font-bold text-[11px]">
                            {a.assigned_year || "All Years"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-black">{a.alumni_name}</p>
                          <p className="text-[11px] font-mono text-black/65">{a.alumni_email}</p>
                        </td>
                        <td className="py-3.5 px-4 text-black/65">
                          {a.assigned_at ? new Date(a.assigned_at).toLocaleDateString("en-IN") : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
          ) : (
          /* 2. ALUMNI ANCHOR REQUESTS (Separate View) */
          <section className="bg-white border border-black/15 rounded-xl p-6 space-y-4">
            <div className="border-b border-black/15 pb-3">
              <h2 className="font-heading font-bold text-base text-black flex items-center gap-2">
                <UserGroupIcon className="w-5 h-5 text-brand" />
                <span>Anchor Requests & Year-Wise Assignment</span>
              </h2>
              <p className="text-xs text-black/65 mt-0.5">
                Select both the College and the Student Year (e.g., 1st Year, 2nd Year) for each alumni anchor.
              </p>
            </div>

            {anchorRequests.length === 0 ? (
              <p className="text-xs text-black/65 py-10 text-center">No alumni anchor requests received yet.</p>
            ) : (
            <div className="space-y-3">
                {anchorRequests.map((reqItem) => {
                  const chosenCollege =
                    assignCollegeMap[reqItem.id] ??
                    reqItem.assigned_college ??
                    reqItem.preferred_college ??
                    "";
                  const chosenYear =
                    assignYearMap[reqItem.id] ??
                    reqItem.assigned_year ??
                    "1st Year";
                  return (
                    <div
                      key={reqItem.id}
                      className="p-4 rounded-xl border border-black/15 bg-black/[0.02] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-heading font-bold text-sm text-black">{reqItem.alumni_name}</span>
                          <span className="text-[11px] font-mono text-black/65">{reqItem.alumni_email}</span>
                          <span
                            className={`text-[10px] font-heading font-bold uppercase px-2 py-0.5 rounded-full ${
                              reqItem.status === "assigned"
                                ? "bg-brand text-black"
                                : reqItem.status === "rejected"
                                ? "bg-black/10 text-black/65"
                                : "bg-black text-brand"
                            }`}
                          >
                            {reqItem.status === "assigned"
                              ? `${reqItem.assigned_college} (${reqItem.assigned_year || "All Years"})`
                              : reqItem.status}
                          </span>
                        </div>
                        <p className="text-xs text-black/75">
                          {reqItem.alumni_batch ? `Batch: ${reqItem.alumni_batch} • ` : ""}
                          {reqItem.alumni_company ? `Company: ${reqItem.alumni_company} • ` : ""}
                          {reqItem.preferred_college ? `Preferred College: ${reqItem.preferred_college}` : ""}
                        </p>
                        {reqItem.motivation && (
                          <p className="text-xs text-black/65 italic">“{reqItem.motivation}”</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <select
                          value={chosenCollege}
                          onChange={(e) =>
                            setAssignCollegeMap((prev) => ({ ...prev, [reqItem.id]: e.target.value }))
                          }
                          className="bg-white border border-black/15 rounded-md px-3 py-2 text-xs font-semibold text-black min-w-[200px]"
                        >
                          <option value="">Select College</option>
                          {collegeList.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name} ({c.count} students)
                            </option>
                          ))}
                          {reqItem.preferred_college &&
                            !collegeList.some(
                              (c) => c.name.toLowerCase() === String(reqItem.preferred_college).toLowerCase()
                            ) && (
                              <option value={reqItem.preferred_college}>{reqItem.preferred_college}</option>
                            )}
                        </select>

                        <select
                          value={chosenYear}
                          onChange={(e) =>
                            setAssignYearMap((prev) => ({ ...prev, [reqItem.id]: e.target.value }))
                          }
                          className="bg-white border border-black/15 rounded-md px-3 py-2 text-xs font-semibold text-black"
                        >
                          {YEAR_OPTIONS.map((yr) => (
                            <option key={yr} value={yr}>{yr}</option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={assigningId === reqItem.id}
                          onClick={() => handleAssign(reqItem.id, chosenCollege, chosenYear)}
                          className="px-4 py-2 bg-brand hover:brightness-95 text-black font-heading font-bold text-xs rounded-md border border-brand transition cursor-pointer disabled:opacity-50"
                        >
                          {assigningId === reqItem.id
                            ? "Assigning..."
                            : reqItem.status === "assigned"
                            ? "Update Assignment"
                            : "Assign Anchor"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}
        </main>
      </div>

      <SignOutModal
        isOpen={isSignOutModalOpen}
        onClose={() => setIsSignOutModalOpen(false)}
      />
    </div>
  );
}
