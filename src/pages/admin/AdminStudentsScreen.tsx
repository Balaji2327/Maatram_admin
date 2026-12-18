"use client";

import ScholarProfile from "../../components/ScholarProfile";
import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  CheckIcon,
  UserGroupIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  AcademicCapIcon,
  EnvelopeIcon,
  PhoneIcon,
  MapPinIcon,
  CheckBadgeIcon,
  EyeIcon,
  XMarkIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
  BuildingLibraryIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { getAdminToken, adminApi, getAdminCachedData, setAdminCachedData, subscribeToAdminCache } from "../../lib/api";
import AdminSidebar from "../../components/AdminSidebar";
import SignOutModal from "../../components/SignOutModal";

interface SubjectMark {
  id: string;
  code: string;
  name: string;
  credits: number;
  internal1: string;
  internal2: string;
  modelExam: string;
  attendance: string;
  semesterExam: string;
  gradePoint: number | null;
  status: "Cleared" | "Arrear" | "In Progress";
}

interface SemesterRecord {
  sem: number;
  gpa: number | null;
  creditsEarned: number;
  totalCredits: number;
  status: "Cleared" | "In Progress" | "Upcoming" | "Arrear";
  standingArrears: number;
  subjects: SubjectMark[];
}

interface StudentItem {
  id: string;
  email: string;
  full_name: string;
  roll_number: string;
  phone: string;
  dob?: string;
  gender?: string;
  blood_group?: string;
  district?: string;
  college?: string;
  degree?: string;
  year?: string;
  cgpa?: string;
  status?: string;
  current_stage?: string;
  academic_records?: SemesterRecord[];
  academic_updated_at?: string;
  metadata?: any;
}

export default function AdminStudentsScreen() {
  const router = useRouter();
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<StudentItem | null>(null);
  const [studentDetailsTab, setStudentDetailsTab] = useState<"profile" | "academics">("profile");

  // Admin Academic Edit State
  const [adminAcademicRecords, setAdminAcademicRecords] = useState<SemesterRecord[]>([]);
  const [selectedAdminSem, setSelectedAdminSem] = useState(1);
  const [isEditingSubject, setIsEditingSubject] = useState(false);
  const [subjectForm, setSubjectForm] = useState<Partial<SubjectMark>>({});
  const [isSavingAcademics, setIsSavingAcademics] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  // College-wise Grid & Alumni Anchor State
  const [selectedCollege, setSelectedCollege] = useState<string | null>(null);
  const [selectedCollegeYear, setSelectedCollegeYear] = useState<string>("All Years");
  const [anchorRequests, setAnchorRequests] = useState<any[]>([]);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [isAssignAnchorModalOpen, setIsAssignAnchorModalOpen] = useState(false);
  const [modalSelectedAnchorId, setModalSelectedAnchorId] = useState<string>("");
  const [modalAssignYear, setModalAssignYear] = useState<string>("1st Year");

  useEffect(() => {
    const cachedStudents = getAdminCachedData<StudentItem[]>("students");
    if (cachedStudents) setStudents(cachedStudents);

    const token = getAdminToken();
    if (!token) {
      router.replace("/admin/login");
    }
  }, [router]);

  const fetchStudents = async () => {
    try {
      const res = await adminApi.getStudents();
      if (res && res.success && Array.isArray(res.data)) {
        setStudents(res.data);
        setAdminCachedData("students", res.data);
      }
    } catch (err) {
      console.error("Error fetching students:", err);
    }
  };

  const fetchAnchorData = async () => {
    try {
      const res = await adminApi.getAnchorRequests();
      if (res && res.success && res.data) {
        setAnchorRequests(res.data.requests || []);
      }
    } catch (err) {
      console.error("Error fetching anchor data:", err);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeToAdminCache("students", () => {
      const cached = getAdminCachedData<StudentItem[]>("students");
      if (cached) setStudents(cached);
    });
    fetchStudents();
    fetchAnchorData();
    return unsubscribe;
  }, []);

  const openStudentModal = async (student: StudentItem, tab: "profile" | "academics" = "profile") => {
    setSelectedStudent(student);
    setStudentDetailsTab(tab);
    setIsEditingSubject(false);
    setSelectedAdminSem(1);

    if (student.academic_records && student.academic_records.length > 0) {
      setAdminAcademicRecords(student.academic_records);
    } else {
      try {
        const res = await adminApi.getStudentAcademics(student.email);
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setAdminAcademicRecords(res.data);
        } else {
          setAdminAcademicRecords([]);
        }
      } catch {
        setAdminAcademicRecords([]);
      }
    }
  };

  const handleSaveAcademicChanges = async () => {
    if (!selectedStudent?.email) return;
    setIsSavingAcademics(true);
    try {
      const res = await adminApi.saveStudentAcademics(selectedStudent.email, {
        records: adminAcademicRecords,
        cgpa: selectedStudent.cgpa,
      });
      if (res.success) {
        setToastMessage("Academic records updated successfully in database!");
        setTimeout(() => setToastMessage(""), 4000);
        fetchStudents();
      } else {
        alert("Failed to save academic records: " + (res.message || "Unknown error"));
      }
    } catch (err: any) {
      alert("Error saving academic records: " + err.message);
    } finally {
      setIsSavingAcademics(false);
    }
  };

  const handleSubjectDelete = (subjectId: string) => {
    if (!confirm("Are you sure you want to remove this course mark?")) return;
    const updated = adminAcademicRecords.map((sem) => {
      if (sem.sem !== selectedAdminSem) return sem;
      return {
        ...sem,
        subjects: sem.subjects.filter((s) => s.id !== subjectId),
      };
    });
    setAdminAcademicRecords(updated);
  };

  const handleSaveSubjectForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectForm.code?.trim() || !subjectForm.name?.trim()) {
      alert("Subject Code and Course Name are required");
      return;
    }

    const updated = adminAcademicRecords.map((sem) => {
      if (sem.sem !== selectedAdminSem) return sem;
      const subjects = [...(sem.subjects || [])];
      const existingIdx = subjects.findIndex((s) => s.id === subjectForm.id);

      const record: SubjectMark = {
        id: subjectForm.id || `sub-${Date.now()}`,
        code: (subjectForm.code || "").trim().toUpperCase(),
        name: (subjectForm.name || "").trim(),
        credits: Number(subjectForm.credits) || 3,
        internal1: subjectForm.internal1 || "—",
        internal2: subjectForm.internal2 || "—",
        modelExam: subjectForm.modelExam || "—",
        attendance: subjectForm.attendance || "95%",
        semesterExam: subjectForm.semesterExam || "—",
        gradePoint: subjectForm.status === "Cleared" ? 8.5 : null,
        status: subjectForm.status || "In Progress",
      };

      if (existingIdx !== -1) {
        subjects[existingIdx] = record;
      } else {
        subjects.push(record);
      }

      return {
        ...sem,
        subjects,
      };
    });

    setAdminAcademicRecords(updated);
    setIsEditingSubject(false);
    setSubjectForm({});
  };

  const collegeGroups = useMemo(() => {
    const map = new Map<string, StudentItem[]>();
    students.forEach((s) => {
      const col = (s.college || "Unassigned College").trim() || "Unassigned College";
      if (!map.has(col)) map.set(col, []);
      map.get(col)!.push(s);
    });
    return Array.from(map.entries())
      .map(([college, list]) => {
        const anchors = anchorRequests.filter(
          (r) =>
            r.status === "assigned" &&
            String(r.assigned_college || "").trim().toLowerCase() === college.toLowerCase()
        );
        return { college, students: list, anchors };
      })
      .sort((a, b) => b.students.length - a.students.length || a.college.localeCompare(b.college));
  }, [students, anchorRequests]);

  const filteredCollegeGroups = useMemo(() => {
    if (!searchTerm.trim() || selectedCollege) return collegeGroups;
    const q = searchTerm.toLowerCase();
    return collegeGroups.filter(
      (g) =>
        g.college.toLowerCase().includes(q) ||
        g.anchors.some((a) => a.alumni_name?.toLowerCase().includes(q) || a.assigned_year?.toLowerCase().includes(q)) ||
        g.students.some((s) => s.full_name?.toLowerCase().includes(q) || s.degree?.toLowerCase().includes(q))
    );
  }, [collegeGroups, searchTerm, selectedCollege]);

  const normalizeYearKey = (yr?: string) => {
    const raw = String(yr || "").trim().toLowerCase();
    if (!raw || raw === "all" || raw === "all years") return "";
    const digit = raw.match(/\d+/)?.[0];
    if (digit) return digit;
    if (raw.includes("first")) return "1";
    if (raw.includes("second")) return "2";
    if (raw.includes("third")) return "3";
    if (raw.includes("fourth")) return "4";
    return raw;
  };

  const filteredStudents = useMemo(() => {
    let base = selectedCollege
      ? students.filter(
          (s) => ((s.college || "Unassigned College").trim() || "Unassigned College") === selectedCollege
        )
      : students;
    const yearKey = normalizeYearKey(selectedCollegeYear);
    if (selectedCollege && yearKey) {
      base = base.filter((s) => normalizeYearKey(s.year) === yearKey);
    }
    if (!searchTerm.trim()) return base;
    const q = searchTerm.toLowerCase();
    return base.filter(
      (s) =>
        s.full_name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.roll_number?.toLowerCase().includes(q) ||
        s.college?.toLowerCase().includes(q) ||
        s.degree?.toLowerCase().includes(q) ||
        s.district?.toLowerCase().includes(q)
    );
  }, [students, searchTerm, selectedCollege, selectedCollegeYear]);

  const handleAssignCollege = async (reqId: string, collegeName: string, yearName = "All Years") => {
    if (!collegeName.trim()) {
      setToastMessage("Please select a college to assign.");
      setTimeout(() => setToastMessage(""), 3000);
      return;
    }
    setAssigningId(reqId);
    try {
      const res = await adminApi.assignAnchorCollege(reqId, {
        assigned_college: collegeName.trim(),
        assigned_year: yearName,
        action: "assign",
      });
      if (res.success) {
        setToastMessage(`Assigned ${collegeName.trim()} (${yearName}) to anchor.`);
        setTimeout(() => setToastMessage(""), 3500);
        setIsAssignAnchorModalOpen(false);
        setModalSelectedAnchorId("");
        await fetchAnchorData();
      } else {
        setToastMessage(res.message || "Failed to assign college.");
      }
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-black font-primary flex">
      {/* 1. Yellow & White Sidebar */}
      <AdminSidebar
        activeTab="students"
        onSignOutClick={() => setIsSignOutModalOpen(true)}
      />

      {/* 2. Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        <main className="w-full px-4 sm:px-6 lg:px-10 py-8 space-y-8 flex-1">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-heading font-bold text-2xl sm:text-3xl text-black tracking-tight">
                {selectedCollege ? selectedCollege : "Students Directory (College-Wise)"}
              </h1>
              <p className="font-primary text-xs sm:text-sm text-black mt-1">
                {selectedCollege
                  ? `Viewing ${filteredStudents.length} scholar(s) enrolled in ${selectedCollege}.`
                  : "Select a college card to inspect its students and assigned Alumni Anchor."}
              </p>
            </div>
          </div>

          {!selectedCollege ? (
            <>
              {/* Search & Filter Bar for Colleges */}
              <div className="bg-white border border-black/15 rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:w-96">
                  <MagnifyingGlassIcon className="w-4 h-4 text-black/65 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search college, anchor, or student..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs rounded-md border border-black/15 bg-black/5 text-black placeholder:text-black/65 focus:outline-none focus:border-brand focus:bg-white transition"
                  />
                </div>
                <span className="text-xs font-semibold text-black/65">
                  {filteredCollegeGroups.length} Colleges • {students.length} Total Students
                </span>
              </div>

              {/* College Grid */}
              {filteredCollegeGroups.length === 0 ? (
                <div className="bg-white border border-black/15 rounded-xl py-16 text-center text-black/65">
                  <BuildingLibraryIcon className="w-10 h-10 mx-auto mb-2 stroke-1" />
                  <p className="text-sm font-semibold text-black">No Colleges Found</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredCollegeGroups.map((group) => (
                    <button
                      key={group.college}
                      type="button"
                      onClick={() => {
                        setSelectedCollege(group.college);
                        setSelectedCollegeYear("All Years");
                        setSearchTerm("");
                      }}
                      className="text-left bg-white border border-black/15 hover:border-brand rounded-xl p-5 space-y-4 transition cursor-pointer group flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="w-10 h-10 rounded-lg bg-brand/15 border border-brand/50 flex items-center justify-center shrink-0">
                            <BuildingLibraryIcon className="w-5 h-5 text-black" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-black/5 border border-black/15 text-[11px] font-heading font-bold text-black">
                            {group.students.length} Student{group.students.length === 1 ? "" : "s"}
                          </span>
                        </div>
                        <h3 className="font-heading font-bold text-base text-black group-hover:text-black leading-snug">
                          {group.college}
                        </h3>
                        <div className="text-xs text-black/65 space-y-1">
                          {group.anchors.length > 0 ? (
                            group.anchors.map((a: any) => (
                              <p key={a.id}>
                                <span className="font-semibold text-black">{a.assigned_year || "All Years"}:</span>{" "}
                                {a.alumni_name}
                              </p>
                            ))
                          ) : (
                            <p>No anchor assigned yet</p>
                          )}
                        </div>
                      </div>
                      <div className="pt-3 border-t border-black/10 flex items-center justify-between text-xs font-heading font-bold text-black">
                        <span>View Students</span>
                        <span className="group-hover:translate-x-0.5 transition">→</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Back + Search + Year Filter + Assign Anchor Toolbar */}
              <div className="bg-white border border-black/15 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCollege(null);
                      setSelectedCollegeYear("All Years");
                      setSearchTerm("");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-black/15 bg-black/5 hover:bg-black/10 text-xs font-heading font-bold text-black cursor-pointer shrink-0 transition"
                  >
                    <ArrowLeftIcon className="w-3.5 h-3.5" />
                    <span>All Colleges</span>
                  </button>
                  <div className="relative flex-1 max-w-md">
                    <MagnifyingGlassIcon className="w-4 h-4 text-black/65 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search students in this college..."
                      className="w-full h-9 pl-9 pr-3.5 text-xs rounded-lg border border-black/15 bg-black/5 text-black placeholder:text-black/65 focus:outline-none focus:border-brand focus:bg-white transition"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <select
                    value={selectedCollegeYear}
                    onChange={(e) => setSelectedCollegeYear(e.target.value)}
                    aria-label="Filter by student year"
                    className="h-9 bg-black/5 border border-black/15 rounded-lg px-3 text-xs font-heading font-bold text-black focus:outline-none focus:border-brand focus:bg-white cursor-pointer transition"
                  >
                    {["All Years", "1st Year", "2nd Year", "3rd Year", "4th Year"].map((yr) => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                  {anchorRequests
                    .filter(
                      (r) =>
                        r.status === "assigned" &&
                        String(r.assigned_college || "").trim().toLowerCase() === selectedCollege.toLowerCase()
                    )
                    .map((a: any) => (
                      <span
                        key={a.id}
                        className="h-9 inline-flex items-center px-3 rounded-lg bg-brand/15 border border-brand/60 text-xs font-heading font-bold text-black"
                      >
                        {a.assigned_year || "All Years"}: {a.alumni_name}
                      </span>
                    ))}
                  <button
                    type="button"
                    onClick={() => {
                      setModalSelectedAnchorId("");
                      setModalAssignYear(selectedCollegeYear === "All Years" ? "1st Year" : selectedCollegeYear);
                      setIsAssignAnchorModalOpen(true);
                    }}
                    className="h-9 inline-flex items-center px-4 rounded-lg bg-black text-brand text-xs font-heading font-bold cursor-pointer hover:bg-black/90 transition"
                  >
                    Assign Anchor
                  </button>
                </div>
              </div>

              {toastMessage && (
                <div className="p-3 rounded-lg bg-brand/15 border border-brand text-xs font-bold text-black">
                  {toastMessage}
                </div>
              )}

              {/* Student Table (Full width responsive layout without side-scrolling) */}
          <div className="bg-white border border-black/15 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-black/15 text-black/65 font-heading text-[11px] uppercase tracking-wider bg-black/5">
                  <th className="py-3.5 px-5 w-1/4">Scholar Student</th>
                  <th className="py-3.5 px-4 w-1/3">College & Degree</th>
                  <th className="py-3.5 px-4 w-1/6">Year & CGPA</th>
                  <th className="py-3.5 px-4 w-1/5">District & Email</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/15 font-medium">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-black/65">
                      <UserGroupIcon className="w-10 h-10 mx-auto mb-2 text-black/65 stroke-1" />
                      <p className="text-sm font-semibold text-black">No Students Found</p>
                      <p className="text-xs text-black/65 mt-1">
                        No students matched your search criteria.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-brand/15 transition">
                      {/* Student Name & Roll */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-brand/15 text-black font-bold flex items-center justify-center text-xs shrink-0">
                            {s.full_name?.charAt(0) || "S"}
                          </div>
                          <div>
                            <p className="font-semibold text-black">{s.full_name}</p>
                            <span className="font-mono text-[10px] text-black/65">{s.roll_number}</span>
                          </div>
                        </div>
                      </td>

                      {/* College & Degree */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-black">{s.college}</p>
                        <p className="text-[11px] text-black/65 mt-0.5">{s.degree}</p>
                      </td>

                      {/* Year & CGPA */}
                      <td className="py-3.5 px-4">
                        <p className="text-black font-medium">{s.year}</p>
                        <span className="inline-block text-[10px] font-bold text-black bg-brand/15 px-1.5 py-0.2 rounded mt-0.5">
                          CGPA: {s.cgpa}
                        </span>
                      </td>

                      {/* District & Email */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 text-black font-medium">
                          <MapPinIcon className="w-3.5 h-3.5 text-black/65 shrink-0" />
                          {s.district}
                        </span>
                        <a
                          href={`mailto:${s.email}`}
                          className="text-black/65 hover:text-black flex items-center gap-1 font-mono text-[11px] mt-0.5"
                        >
                          <EnvelopeIcon className="w-3.5 h-3.5 text-black/65 shrink-0" />
                          <span className="truncate">{s.email}</span>
                        </a>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStudentModal(s, "academics")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-black bg-black/5 hover:bg-brand cursor-pointer transition-colors"
                            title="Inspect & Edit Academic Marks"
                          >
                            <AcademicCapIcon className="w-3.5 h-3.5" />
                            <span>Academics</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
            </>
          )}
        </main>
      </div>

      {/* Student Details & Academics Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-6 sm:p-7 shadow-sm space-y-5 max-h-[92vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-black/15">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-lg bg-brand/15 text-black font-bold flex items-center justify-center text-base font-heading shrink-0">
                  {selectedStudent.full_name?.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-heading font-bold text-lg text-black">
                      {selectedStudent.full_name}
                    </h3>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-black/5 text-black">
                      {selectedStudent.roll_number}
                    </span>
                  </div>
                  <p className="text-xs text-black/65 font-mono mt-0.5">{selectedStudent.email}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 rounded-md text-black/65 hover:text-black hover:bg-black/5 transition cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Segmented Tabs: Profile vs Academics */}
            <div className="flex items-center p-1 bg-black/5 rounded-lg border border-black/15">
              <button
                type="button"
                onClick={() => setStudentDetailsTab("academics")}
                className={`flex-1 py-2 text-center rounded-md font-heading font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  studentDetailsTab === "academics"
                    ? "bg-white text-black border border-black/15"
                    : "text-black hover:text-black"
                }`}
              >
                <AcademicCapIcon className="w-4 h-4 text-black" />
                <span>Academic Marks & Semesters</span>
              </button>
              <button
                type="button"
                onClick={() => setStudentDetailsTab("profile")}
                className={`flex-1 py-2 text-center rounded-md font-heading font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  studentDetailsTab === "profile"
                    ? "bg-white text-black border border-black/15"
                    : "text-black hover:text-black"
                }`}
              >
                <EyeIcon className="w-4 h-4 text-black" />
                <span>Scholar Profile & Schooling</span>
              </button>
            </div>

            {/* ================= TAB 1: ACADEMICS & MARKS (LIVE DATABASE EDITING) ================= */}
            {studentDetailsTab === "academics" ? (
              <div className="space-y-4 text-xs">
                {/* Semester Selector Pill Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((semNum) => {
                    const hasData = adminAcademicRecords.some(
                      (r) => r.sem === semNum && r.subjects && r.subjects.length > 0
                    );
                    const isSelected = selectedAdminSem === semNum;
                    return (
                      <button
                        key={semNum}
                        type="button"
                        onClick={() => {
                          setSelectedAdminSem(semNum);
                          setIsEditingSubject(false);
                        }}
                        className={`px-3 py-1.5 rounded-md font-heading font-bold text-xs whitespace-nowrap transition cursor-pointer flex items-center gap-1 ${
                          isSelected
                            ? "bg-brand text-black border border-brand"
                            : hasData
                            ? "bg-brand/15 text-black border border-brand/60 hover:bg-brand/15"
                            : "bg-black/5 text-black border border-black/15 hover:bg-black/5"
                        }`}
                      >
                        <span>Semester {semNum}</span>
                        {hasData && <span className="text-[10px] font-bold"><CheckIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>}
                      </button>
                    );
                  })}
                </div>

                {/* Semester Summary Header */}
                <div className="p-3 bg-brand/15 border border-brand/60 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <span className="font-heading font-bold text-sm text-black">
                      Semester {selectedAdminSem} Course Marks
                    </span>
                    <span className="text-[11px] text-black/65 block">
                      {(adminAcademicRecords.find((r) => r.sem === selectedAdminSem)?.subjects || []).length} Subjects recorded • GPA: {adminAcademicRecords.find((r) => r.sem === selectedAdminSem)?.gpa || "N/A"}
                    </span>
                  </div>

                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-white border border-black/15 text-black/70">
                    Read-Only Student Record
                  </span>
                </div>

                {/* Marks Details Table */}
                <div className="border border-black/15 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-black/5 text-black font-heading text-[10px] uppercase tracking-wider border-b border-black/15">
                      <tr>
                        <th className="py-2.5 px-3 font-bold">Subject Code</th>
                        <th className="py-2.5 px-3 font-bold">Course Title</th>
                        <th className="py-2.5 px-3 font-bold text-center">CAT 1</th>
                        <th className="py-2.5 px-3 font-bold text-center">CAT 2</th>
                        <th className="py-2.5 px-3 font-bold text-center">Model Exam</th>
                        <th className="py-2.5 px-3 font-bold text-center">End Sem</th>
                        <th className="py-2.5 px-3 font-bold text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/15">
                      {((adminAcademicRecords.find((r) => r.sem === selectedAdminSem)?.subjects) || []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-black/65">
                            No subject marks recorded for Semester {selectedAdminSem} yet.
                          </td>
                        </tr>
                      ) : (
                        (adminAcademicRecords.find((r) => r.sem === selectedAdminSem)?.subjects || []).map((sub) => (
                          <tr key={sub.id} className="hover:bg-black/5">
                            <td className="py-2.5 px-3 font-mono font-bold text-black">{sub.code}</td>
                            <td className="py-2.5 px-3 text-black">{sub.name}</td>
                            <td className="py-2.5 px-3 text-center font-mono">{sub.internal1}</td>
                            <td className="py-2.5 px-3 text-center font-mono">{sub.internal2}</td>
                            <td className="py-2.5 px-3 text-center font-mono">{sub.modelExam}</td>
                            <td className="py-2.5 px-3 text-center font-bold text-black">{sub.semesterExam}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                  sub.status === "Cleared"
                                    ? "bg-brand/15 text-black border border-brand/60"
                                    : sub.status === "Arrear"
                                    ? "bg-brand/15 text-black border border-brand/60"
                                    : "bg-brand/15 text-black border border-brand/60"
                                }`}
                              >
                                {sub.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <ScholarProfile onSaved={fetchStudents} key={selectedStudent.id} endpoint={`/admin/students/${selectedStudent.id}/profile`} />
            )}

            <div className="flex justify-end pt-2 border-t border-black/15">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="px-5 py-2 text-xs font-semibold rounded-md bg-black text-white hover:bg-black transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Anchor Modal */}
      {isAssignAnchorModalOpen && selectedCollege && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setIsAssignAnchorModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl max-w-lg w-full p-6 shadow-sm space-y-5 border border-black/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/15">
              <div>
                <h3 className="font-heading font-bold text-base text-black">Assign Anchor</h3>
                <p className="text-xs text-black/65 mt-0.5">{selectedCollege}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAssignAnchorModalOpen(false)}
                className="p-1.5 rounded-md text-black/65 hover:text-black hover:bg-black/5 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-heading font-bold text-black mb-1">Student Year</label>
                <select
                  value={modalAssignYear}
                  onChange={(e) => setModalAssignYear(e.target.value)}
                  className="w-full bg-black/5 border border-black/15 rounded-md px-3 py-2 font-semibold text-black"
                >
                  {["1st Year", "2nd Year", "3rd Year", "4th Year"].map((yr) => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block font-heading font-bold text-black">
                  Select Registered Alumni Anchor ({anchorRequests.length})
                </label>
                {anchorRequests.length === 0 ? (
                  <p className="p-4 rounded-lg bg-black/5 border border-black/10 text-black/65 text-center">
                    No alumni have registered as Anchor yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {anchorRequests.map((reqItem) => {
                      const isPicked = modalSelectedAnchorId === reqItem.id;
                      return (
                        <button
                          key={reqItem.id}
                          type="button"
                          onClick={() => setModalSelectedAnchorId(reqItem.id)}
                          className={`w-full text-left p-3 rounded-lg border transition cursor-pointer flex items-center justify-between gap-3 ${
                            isPicked
                              ? "bg-brand/15 border-brand"
                              : "bg-white border-black/15 hover:bg-black/[0.02]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-heading font-bold text-sm text-black truncate">
                              {reqItem.alumni_name}
                            </p>
                            <p className="text-[11px] font-mono text-black/65 truncate">{reqItem.alumni_email}</p>
                            {(reqItem.alumni_batch || reqItem.alumni_company) && (
                              <p className="text-[11px] text-black/65 mt-0.5">
                                {[reqItem.alumni_batch && `Batch ${reqItem.alumni_batch}`, reqItem.alumni_company]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-[10px] font-heading font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                              reqItem.status === "assigned" ? "bg-brand text-black" : "bg-black/10 text-black"
                            }`}
                          >
                            {reqItem.status === "assigned"
                              ? `${reqItem.assigned_college} (${reqItem.assigned_year || "All"})`
                              : reqItem.status}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-black/15">
              <button
                type="button"
                onClick={() => setIsAssignAnchorModalOpen(false)}
                className="px-4 py-2 text-xs font-heading font-bold rounded-md border border-black/15 bg-white hover:bg-black/5 text-black cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!modalSelectedAnchorId || assigningId === modalSelectedAnchorId}
                onClick={() => handleAssignCollege(modalSelectedAnchorId, selectedCollege, modalAssignYear)}
                className="px-4 py-2 text-xs font-heading font-bold rounded-md bg-brand hover:brightness-95 text-black border border-brand cursor-pointer disabled:opacity-50"
              >
                {assigningId ? "Assigning..." : "Assign Anchor"}
              </button>
            </div>
          </div>
        </div>
      )}

      <SignOutModal
        isOpen={isSignOutModalOpen}
        onClose={() => setIsSignOutModalOpen(false)}
      />
    </div>
  );
}
