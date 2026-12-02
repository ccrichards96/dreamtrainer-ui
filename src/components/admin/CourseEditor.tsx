import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  Save,
  X,
  AlertCircle,
  Copy,
  Check,
  UserPlus,
  Trash2,
  Loader2,
  ChevronDown,
  ChevronUp,
  Mail,
  MoreHorizontal,
  Plus,
  Layers,
  Upload,
  Image as ImageIcon,
} from "lucide-react";
import {
  Course,
  CourseExpert,
  CoursePartner,
  CourseLevel,
  CourseStatus,
  ListingStatus,
} from "../../types/modules";
import { PartnerCourseRole } from "../../types/partner";
import InvitePartnerModal from "./InvitePartnerModal";
import { toast } from "../toast";
import { Category } from "../../types/categories";
import { User } from "../../types/user";
import CategoryMultiSelect from "./CategoryMultiSelect";
import { updateCourse, uploadCourseImage } from "../../services/api/modules";
import RichTextEditor, { TOOLBAR_BASIC } from "../RichTextEditor";
import courseExpertsService from "../../services/api/course-experts";
import coursePartnersService from "../../services/api/course-partners";
import courseLevelsService from "../../services/api/course-levels";
import { invitePartners, getPartnerInvites, CourseInvite } from "../../services/api/course-invites";
import { getAllCategories } from "../../services/api/categories";
import { getUsersPaginated } from "../../services/api/admin";
import RevokeInviteModal from "./RevokeInviteModal";
import DeleteCourseLevelModal from "./DeleteCourseLevelModal";
import { getPlainTextLength } from "../../utils/htmlSanitizer";

interface CourseEditorProps {
  course: Course;
  onSave: () => void;
  onCancel: () => void;
}

const STATUS_LABELS: Record<CourseStatus, string> = {
  [CourseStatus.DRAFT]: "Draft",
  [CourseStatus.PENDING_REVIEW]: "Pending Review",
  [CourseStatus.WAITLIST]: "Waitlist",
  [CourseStatus.PUBLISHED]: "Published",
  [CourseStatus.ARCHIVED]: "Archived",
};

const STATUS_COLORS: Record<CourseStatus, string> = {
  [CourseStatus.DRAFT]: "bg-gray-100 text-gray-700",
  [CourseStatus.PENDING_REVIEW]: "bg-yellow-100 text-yellow-700",
  [CourseStatus.WAITLIST]: "bg-blue-100 text-blue-700",
  [CourseStatus.PUBLISHED]: "bg-green-100 text-green-700",
  [CourseStatus.ARCHIVED]: "bg-red-100 text-red-700",
};

// Tag input for arrays like learningObjectives, prerequisites, targetAudiences
function TagInput({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}) {
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const addTag = () => {
    const trimmed = inputValue.trim();
    if (trimmed && !values.includes(trimmed)) {
      onChange([...values, trimmed]);
    }
    setInputValue("");
  };

  const removeTag = (index: number) => {
    onChange(values.filter((_, i) => i !== index));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addTag();
    } else if (e.key === "Backspace" && inputValue === "" && values.length > 0) {
      removeTag(values.length - 1);
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <div
        className="min-h-[42px] w-full px-3 py-2 border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent bg-white flex flex-wrap gap-2 cursor-text"
        onClick={() => inputRef.current?.focus()}
      >
        {values.map((tag, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-sm"
          >
            {tag}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeTag(i);
              }}
              className="hover:text-blue-600"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={addTag}
          placeholder={values.length === 0 ? placeholder : ""}
          className="flex-1 min-w-[120px] outline-none text-base sm:text-sm bg-transparent"
        />
      </div>
      <p className="text-xs text-gray-400 mt-1">Press Enter or click away to add an item</p>
    </div>
  );
}

const CourseEditor: React.FC<CourseEditorProps> = ({ course, onSave, onCancel }) => {
  const [formData, setFormData] = useState({
    name: course.name || "",
    description: course.description || "",
    imageUrl: course.imageUrl || "",
    slug: course.slug || "",
    categoryIds:
      course.courseCategories?.map((cc) => cc.categoryId) ??
      (course.categoryId ? [course.categoryId] : []),
    status: course.status || CourseStatus.DRAFT,
    listingStatus: course.listingStatus || ListingStatus.PRIVATE,
    welcomeVideoUrl: course.welcomeVideoUrl || "",
    welcomeContent: course.welcomeContent || "",
    featuredVideoUrl: course.featuredVideoUrl || "",
    learningObjectives: course.learningObjectives || [],
    prerequisites: course.prerequisites || [],
    targetAudiences: course.targetAudiences || [],
    stripeProductId: course.stripeProductId || "",
    mailingListId: course.mailingListId || "",
    courseAgreementText: course.courseAgreementText || "",
  });

  const [categories, setCategories] = useState<Category[]>([]);
  const [expertUsers, setExpertUsers] = useState<User[]>([]);
  const [courseExperts, setCourseExperts] = useState<CourseExpert[]>([]);

  // Selection state for adding a new expert
  const [expertSearch, setExpertSearch] = useState("");
  const [selectedExpertProfileId, setSelectedExpertProfileId] = useState("");
  const [selectedExpertLabel, setSelectedExpertLabel] = useState("");
  const [showExpertDropdown, setShowExpertDropdown] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"owner" | "support-expert">("support-expert");
  const comboboxRef = useRef<HTMLDivElement>(null);

  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingExpertsList, setLoadingExpertsList] = useState(false);
  const [loadingCourseExperts, setLoadingCourseExperts] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Selection state for adding a new partner
  const [partnerSearch, setPartnerSearch] = useState("");
  const [selectedPartnerProfileId, setSelectedPartnerProfileId] = useState("");
  const [selectedPartnerLabel, setSelectedPartnerLabel] = useState("");
  const [showPartnerDropdown, setShowPartnerDropdown] = useState(false);
  const [selectedPartnerRole, setSelectedPartnerRole] = useState<PartnerCourseRole>("partner");
  const partnerComboboxRef = useRef<HTMLDivElement>(null);

  const [partnerUsers, setPartnerUsers] = useState<User[]>([]);
  const [coursePartners, setCoursePartners] = useState<CoursePartner[]>([]);
  const [loadingPartnersList, setLoadingPartnersList] = useState(false);
  const [loadingCoursePartners, setLoadingCoursePartners] = useState(true);
  const [partnerActionLoadingId, setPartnerActionLoadingId] = useState<string | null>(null);
  const [partnerSuccess, setPartnerSuccess] = useState<string | null>(null);

  // Invite-by-email state for partners who don't have an account yet
  const [partnerEmailInput, setPartnerEmailInput] = useState("");
  const [partnerInviteRole, setPartnerInviteRole] = useState<PartnerCourseRole>("partner");
  const [isInvitingPartners, setIsInvitingPartners] = useState(false);
  const [isInvitePartnerModalOpen, setIsInvitePartnerModalOpen] = useState(false);
  const [partnerInvites, setPartnerInvites] = useState<CourseInvite[]>([]);
  const [loadingPartnerInvites, setLoadingPartnerInvites] = useState(true);
  const [invitePendingRevocation, setInvitePendingRevocation] = useState<CourseInvite | null>(
    null
  );
  const [openPartnerInviteMenuId, setOpenPartnerInviteMenuId] = useState<string | null>(null);
  const [partnerInviteMenuPosition, setPartnerInviteMenuPosition] = useState<{
    top: number;
    right: number;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [expertSuccess, setExpertSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Course Levels management state
  const [courseLevels, setCourseLevels] = useState<CourseLevel[]>([]);
  const [loadingCourseLevels, setLoadingCourseLevels] = useState(true);
  const [levelActionLoadingId, setLevelActionLoadingId] = useState<string | null>(null);
  const [reorderingLevelId, setReorderingLevelId] = useState<string | null>(null);
  const [editingLevelId, setEditingLevelId] = useState<string | null>(null);
  const [editingLevelName, setEditingLevelName] = useState("");
  const [newLevelName, setNewLevelName] = useState("");
  const [levelSuccess, setLevelSuccess] = useState<string | null>(null);
  const [levelPendingDeletion, setLevelPendingDeletion] = useState<CourseLevel | null>(null);
  // Image upload state
  const [imageUploading, setImageUploading] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getAllCategories()
      .then((data) => setCategories(data.sort((a, b) => a.sortOrder - b.sortOrder)))
      .catch(() => setError("Failed to load categories"))
      .finally(() => setLoadingCategories(false));

    if (course.id) {
      setLoadingCourseExperts(true);
      courseExpertsService
        .getExpertsByCourse(course.id)
        .then((experts) => setCourseExperts(experts))
        .catch(() => setError("Failed to load course experts"))
        .finally(() => setLoadingCourseExperts(false));

      setLoadingCoursePartners(true);
      coursePartnersService
        .getPartnersByCourse(course.id)
        .then((partners) => setCoursePartners(partners))
        .catch(() => setError("Failed to load course partners"))
        .finally(() => setLoadingCoursePartners(false));

      setLoadingPartnerInvites(true);
      getPartnerInvites(course.id)
        .then((invites) => setPartnerInvites(invites))
        .catch((err) => {
          console.error("Error fetching partner invites:", err);
          setPartnerInvites([]);
        })
        .finally(() => setLoadingPartnerInvites(false));

      setLoadingCourseLevels(true);
      courseLevelsService
        .getLevelsByCourse(course.id)
        .then((levels) => setCourseLevels([...levels].sort((a, b) => a.order - b.order)))
        .catch(() => setError("Failed to load course levels"))
        .finally(() => setLoadingCourseLevels(false));
    } else {
      setLoadingCourseExperts(false);
      setLoadingCoursePartners(false);
      setLoadingPartnerInvites(false);
      setLoadingCourseLevels(false);
    }
  }, [course.id]);

  // Debounced expert search - only fires when user is actively searching
  useEffect(() => {
    if (!showExpertDropdown && expertSearch.trim() === "") return;

    const fetchExperts = async () => {
      setLoadingExpertsList(true);
      try {
        const res = await getUsersPaginated({
          search: expertSearch.trim() || undefined,
          limit: 20,
        });
        const experts = res.users.filter((u) => u.expertProfile && u.expertProfile.id);
        setExpertUsers(experts);
      } catch (err) {
        console.error("Expert search error:", err);
      } finally {
        setLoadingExpertsList(false);
      }
    };

    const timer = setTimeout(fetchExperts, 300);
    return () => clearTimeout(timer);
  }, [expertSearch, showExpertDropdown]);

  // Debounced partner search - only fires when user is actively searching
  useEffect(() => {
    if (!showPartnerDropdown && partnerSearch.trim() === "") return;

    const fetchPartners = async () => {
      setLoadingPartnersList(true);
      try {
        const res = await getUsersPaginated({
          search: partnerSearch.trim() || undefined,
          limit: 20,
          isPartner: true,
        });
        const partners = res.users.filter((u) => u.partnerProfile && u.partnerProfile.id);
        setPartnerUsers(partners);
      } catch (err) {
        console.error("Partner search error:", err);
      } finally {
        setLoadingPartnersList(false);
      }
    };

    const timer = setTimeout(fetchPartners, 300);
    return () => clearTimeout(timer);
  }, [partnerSearch, showPartnerDropdown]);

  // Close combobox dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target as Node)) {
        setShowExpertDropdown(false);
      }
      if (partnerComboboxRef.current && !partnerComboboxRef.current.contains(e.target as Node)) {
        setShowPartnerDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredExperts = expertUsers.filter((u) => {
    return !courseExperts.some((ce) => ce.expertProfileId === u.expertProfile?.id);
  });

  const filteredPartners = partnerUsers.filter((u) => {
    return !coursePartners.some((cp) => cp.partnerProfileId === u.partnerProfile?.id);
  });

  const handleSelectExpert = useCallback((user: User) => {
    setSelectedExpertProfileId(user.expertProfile!.id);
    setSelectedExpertLabel(`${user.expertProfile!.displayName} (${user.email})`);
    setShowExpertDropdown(false);
    setExpertSearch("");
  }, []);

  const handleAddExpert = async () => {
    if (!selectedExpertProfileId || !course.id) return;

    setActionLoadingId("add");
    try {
      const newExpert = await courseExpertsService.createCourseExpert({
        expertProfileId: selectedExpertProfileId,
        courseId: course.id,
        role: selectedRole,
      });
      // Try to find the user profile info to render it immediately
      const matchedUser = expertUsers.find((u) => u.expertProfile?.id === selectedExpertProfileId);
      if (matchedUser && matchedUser.expertProfile) {
        newExpert.expertProfile = matchedUser.expertProfile;
      }
      setCourseExperts((prev) => [...prev, newExpert]);
      setSelectedExpertProfileId("");
      setSelectedExpertLabel("");
      setExpertSearch("");
      setExpertSuccess("Course experts updated successfully");
      setTimeout(() => setExpertSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to add expert");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUpdateExpertRole = async (expertId: string, newRole: "owner" | "support-expert") => {
    setActionLoadingId(expertId);
    try {
      const updated = await courseExpertsService.updateCourseExpert(expertId, { role: newRole });
      setCourseExperts((prev) =>
        prev.map((ce) => (ce.id === expertId ? { ...ce, role: updated.role } : ce))
      );
      setExpertSuccess("Course experts updated successfully");
      setTimeout(() => setExpertSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to update expert role");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRemoveExpert = async (expertId: string) => {
    setActionLoadingId(expertId);
    try {
      await courseExpertsService.deleteCourseExpert(expertId);
      setCourseExperts((prev) => prev.filter((ce) => ce.id !== expertId));
      setExpertSuccess("Course experts updated successfully");
      setTimeout(() => setExpertSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to remove expert");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSelectPartner = useCallback((user: User) => {
    setSelectedPartnerProfileId(user.partnerProfile!.id);
    setSelectedPartnerLabel(`${user.partnerProfile!.orgName} (${user.email})`);
    setShowPartnerDropdown(false);
    setPartnerSearch("");
  }, []);

  const handleAddPartner = async () => {
    if (!selectedPartnerProfileId || !course.id) return;

    setPartnerActionLoadingId("add");
    try {
      const newPartner = await coursePartnersService.createCoursePartner({
        partnerProfileId: selectedPartnerProfileId,
        courseId: course.id,
        role: selectedPartnerRole,
      });
      const matchedUser = partnerUsers.find(
        (u) => u.partnerProfile?.id === selectedPartnerProfileId
      );
      if (matchedUser && matchedUser.partnerProfile) {
        newPartner.partnerProfile = {
          id: matchedUser.partnerProfile.id,
          orgName: matchedUser.partnerProfile.orgName,
          logoUrl: matchedUser.partnerProfile.logoUrl,
          user: matchedUser.partnerProfile.user || undefined,
        };
      }
      setCoursePartners((prev) => [...prev, newPartner]);
      setSelectedPartnerProfileId("");
      setSelectedPartnerLabel("");
      setPartnerSearch("");
      setPartnerSuccess("Course partners updated successfully");
      setTimeout(() => setPartnerSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to add partner");
    } finally {
      setPartnerActionLoadingId(null);
    }
  };

  const handleUpdatePartnerRole = async (partnerId: string, newRole: PartnerCourseRole) => {
    setPartnerActionLoadingId(partnerId);
    try {
      const updated = await coursePartnersService.updateCoursePartner(partnerId, {
        role: newRole,
      });
      setCoursePartners((prev) =>
        prev.map((cp) => (cp.id === partnerId ? { ...cp, role: updated.role } : cp))
      );
      setPartnerSuccess("Course partners updated successfully");
      setTimeout(() => setPartnerSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to update partner role");
    } finally {
      setPartnerActionLoadingId(null);
    }
  };

  const handleRemovePartner = async (partnerId: string) => {
    setPartnerActionLoadingId(partnerId);
    try {
      await coursePartnersService.deleteCoursePartner(partnerId);
      setCoursePartners((prev) => prev.filter((cp) => cp.id !== partnerId));
      setPartnerSuccess("Course partners updated successfully");
      setTimeout(() => setPartnerSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to remove partner");
    } finally {
      setPartnerActionLoadingId(null);
    }
  };

  const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleInvitePartners = async () => {
    const email = partnerEmailInput.trim().toLowerCase();
    if (!email || !isValidEmail(email) || !course.id) return;

    setIsInvitingPartners(true);
    try {
      const invited = await invitePartners(course.id, email, partnerInviteRole);
      setPartnerInvites((prev) => [...prev, invited]);
      setPartnerEmailInput("");
      setPartnerSuccess("Successfully sent partner invitation.");
      setTimeout(() => setPartnerSuccess(null), 3000);
      toast.success("Partner invitation sent", { description: email });
    } catch (err: any) {
      setError(err.message || "Failed to send partner invitation");
      toast.error(err.message || "Failed to send partner invitation");
    } finally {
      setIsInvitingPartners(false);
    }
  };

  const handleAddLevel = async () => {
    const name = newLevelName.trim();
    if (!name || !course.id) return;

    const nextOrder =
      courseLevels.length > 0 ? Math.max(...courseLevels.map((l) => l.order)) + 1 : 0;

    setLevelActionLoadingId("add");
    try {
      const newLevel = await courseLevelsService.createCourseLevel(course.id, {
        name,
        order: nextOrder,
      });
      setCourseLevels((prev) => [...prev, newLevel]);
      setNewLevelName("");
      setLevelSuccess("Course levels updated successfully");
      setTimeout(() => setLevelSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to add level");
    } finally {
      setLevelActionLoadingId(null);
    }
  };

  const handleStartEditLevel = (level: CourseLevel) => {
    setEditingLevelId(level.id);
    setEditingLevelName(level.name);
  };

  const handleCancelEditLevel = () => {
    setEditingLevelId(null);
    setEditingLevelName("");
  };

  const handleSaveLevelName = async (levelId: string) => {
    const name = editingLevelName.trim();
    const level = courseLevels.find((l) => l.id === levelId);
    if (!name || !level || !course.id || name === level.name) {
      handleCancelEditLevel();
      return;
    }

    setLevelActionLoadingId(levelId);
    try {
      const updated = await courseLevelsService.updateCourseLevel(course.id, levelId, { name });
      setCourseLevels((prev) => prev.map((l) => (l.id === levelId ? updated : l)));
      setLevelSuccess("Course levels updated successfully");
      setTimeout(() => setLevelSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to rename level");
    } finally {
      setLevelActionLoadingId(null);
      handleCancelEditLevel();
    }
  };

  const handleMoveLevel = async (levelId: string, direction: "up" | "down") => {
    if (!course.id) return;
    const currentIndex = courseLevels.findIndex((l) => l.id === levelId);
    if (currentIndex === -1) return;
    if (direction === "up" && currentIndex === 0) return;
    if (direction === "down" && currentIndex === courseLevels.length - 1) return;

    const newIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    const newList = [...courseLevels];
    [newList[currentIndex], newList[newIndex]] = [newList[newIndex], newList[currentIndex]];

    // Swap the two levels' order values (not sequential reindex) to avoid
    // colliding with any other level's order under the unique-per-course constraint.
    const currentOrder = newList[currentIndex].order;
    const swappedOrder = newList[newIndex].order;
    newList[currentIndex] = { ...newList[currentIndex], order: swappedOrder };
    newList[newIndex] = { ...newList[newIndex], order: currentOrder };

    setCourseLevels(newList);
    setReorderingLevelId(levelId);

    try {
      await courseLevelsService.updateCourseLevel(course.id, newList[currentIndex].id, {
        order: newList[currentIndex].order,
      });
      await courseLevelsService.updateCourseLevel(course.id, newList[newIndex].id, {
        order: newList[newIndex].order,
      });
    } catch (err: any) {
      setError(err.message || "Failed to reorder levels. Please refresh the page.");
      const levels = await courseLevelsService.getLevelsByCourse(course.id);
      setCourseLevels([...levels].sort((a, b) => a.order - b.order));
    } finally {
      setReorderingLevelId(null);
    }
  };

  const handleLevelDeleted = (levelId: string) => {
    setCourseLevels((prev) => prev.filter((l) => l.id !== levelId));
    setLevelSuccess("Course levels updated successfully");
    setTimeout(() => setLevelSuccess(null), 3000);
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await updateCourse(course.id, {
        name: formData.name,
        description: formData.description,
        imageUrl: formData.imageUrl || null,
        slug: formData.slug || undefined,
        // Positions within each category are managed on the Categories screen, not here
        categories: formData.categoryIds.map((categoryId) => ({ categoryId })),
        status: formData.status,
        listingStatus: formData.listingStatus,
        welcomeVideoUrl: formData.welcomeVideoUrl || null,
        welcomeContent:
          getPlainTextLength(formData.welcomeContent) > 0 ? formData.welcomeContent : null,
        featuredVideoUrl: formData.featuredVideoUrl || null,
        learningObjectives: formData.learningObjectives,
        prerequisites: formData.prerequisites,
        targetAudiences: formData.targetAudiences,
        stripeProductId: formData.stripeProductId || null,
        mailingListId: formData.mailingListId || null,
        courseAgreementText: formData.courseAgreementText || null,
      });

      setSuccess(true);
      setTimeout(() => {
        onSave();
      }, 1000);
    } catch (err) {
      setError("Failed to update course. Please try again.");
      console.error("Error updating course:", err);
    } finally {
      setLoading(false);
    }
  };

  const isFormValid = formData.name.trim().length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-lg shadow"
    >
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-medium text-gray-900">Edit Course</h3>
            <p className="text-sm text-gray-500 truncate">ID: {course.id}</p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_COLORS[formData.status as CourseStatus] || "bg-gray-100 text-gray-700"}`}
            >
              {STATUS_LABELS[formData.status as CourseStatus] || formData.status}
            </span>
            <button
              onClick={onCancel}
              className="p-1.5 -m-1.5 text-gray-400 hover:text-gray-600"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-8">
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        {success && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
            <span className="text-green-700">Course updated successfully!</span>
          </div>
        )}

        {/* Section: Status & Visibility */}
        <section>
          <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Status &amp; Visibility
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                Course Status
              </label>
              <select
                id="status"
                name="status"
                value={formData.status}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              >
                {Object.values(CourseStatus).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              {course.status === CourseStatus.DRAFT && (
                <p className="text-xs text-gray-400 mt-1">
                  Currently in Draft — select Published to go live.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="listingStatus"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Listing Status
              </label>
              <select
                id="listingStatus"
                name="listingStatus"
                value={formData.listingStatus}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              >
                <option value={ListingStatus.PRIVATE}>Private — invite-only</option>
                <option value={ListingStatus.PUBLIC}>Public — visible in catalog</option>
              </select>
            </div>
          </div>
        </section>

        {/* Section: Basic Info */}
        <section>
          <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Basic Information
          </h4>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                Course Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter course name"
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={4}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter course description"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="slug" className="block text-sm font-medium text-gray-700 mb-1">
                  Slug
                </label>
                <input
                  type="text"
                  id="slug"
                  name="slug"
                  value={formData.slug}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-base sm:text-sm"
                  placeholder="course-slug"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categories</label>
                <CategoryMultiSelect
                  categories={categories}
                  selectedIds={formData.categoryIds}
                  onChange={(categoryIds) =>
                    setFormData((prev) => ({ ...prev, categoryIds }))
                  }
                  disabled={loadingCategories}
                  placeholder={loadingCategories ? "Loading…" : "Select categories…"}
                />
              </div>
            </div>

            {/* Image Upload */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Course Image</label>

              {/* Hidden file input */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                id="courseImageUpload"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setImageUploading(true);
                  setImageUploadError(null);
                  try {
                    const updated = await uploadCourseImage(course.id, file);
                    setFormData((prev) => ({ ...prev, imageUrl: updated.imageUrl || "" }));
                  } catch (err: any) {
                    setImageUploadError(err.message || "Upload failed");
                  } finally {
                    setImageUploading(false);
                    // Reset so the same file can be re-selected
                    e.target.value = "";
                  }
                }}
              />

              {/* Dropzone */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload course image"
                onClick={() => !imageUploading && imageInputRef.current?.click()}
                onKeyDown={(e) => e.key === "Enter" && !imageUploading && imageInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setIsDraggingOver(false);
                  const file = e.dataTransfer.files[0];
                  if (!file || !file.type.startsWith("image/")) return;
                  setImageUploading(true);
                  setImageUploadError(null);
                  try {
                    const updated = await uploadCourseImage(course.id, file);
                    setFormData((prev) => ({ ...prev, imageUrl: updated.imageUrl || "" }));
                  } catch (err: any) {
                    setImageUploadError(err.message || "Upload failed");
                  } finally {
                    setImageUploading(false);
                  }
                }}
                className={`relative flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed transition-colors cursor-pointer select-none ${
                  isDraggingOver
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50/40"
                } ${ imageUploading ? "cursor-not-allowed opacity-70" : "" }`}
                style={{ minHeight: formData.imageUrl ? "120px" : "140px" }}
              >
                {formData.imageUrl ? (
                  /* Preview mode */
                  <div className="flex items-center gap-4 w-full p-4">
                    <img
                      src={formData.imageUrl}
                      alt="Course thumbnail"
                      className="w-24 h-24 object-cover rounded-lg border border-gray-200 flex-shrink-0 shadow-sm"
                      onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-700 truncate">Current image</p>
                      <p className="text-xs text-gray-400 mt-0.5 truncate">{formData.imageUrl}</p>
                      <p className="text-xs text-blue-600 mt-2 font-medium">
                        {imageUploading ? "Uploading…" : "Click or drag to replace"}
                      </p>
                    </div>
                    {imageUploading && (
                      <Loader2 className="w-5 h-5 animate-spin text-blue-500 flex-shrink-0" />
                    )}
                  </div>
                ) : (
                  /* Empty state */
                  <div className="flex flex-col items-center gap-2 py-8 px-4 text-center">
                    {imageUploading ? (
                      <>
                        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                        <p className="text-sm text-blue-600 font-medium">Uploading image…</p>
                      </>
                    ) : (
                      <>
                        <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                          {isDraggingOver ? (
                            <ImageIcon className="w-6 h-6 text-blue-500" />
                          ) : (
                            <Upload className="w-6 h-6 text-blue-500" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-700">
                            {isDraggingOver ? "Drop image here" : "Upload course image"}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">
                            Drag &amp; drop or <span className="text-blue-600 font-medium">browse</span> · PNG, JPG, WEBP
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Upload error */}
              {imageUploadError && (
                <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  {imageUploadError}
                </p>
              )}

              {/* Manual URL override */}
              <div className="mt-2">
                <label htmlFor="imageUrl" className="block text-xs text-gray-400 mb-1">
                  Or paste an image URL directly
                </label>
                <input
                  type="url"
                  id="imageUrl"
                  name="imageUrl"
                  value={formData.imageUrl}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base sm:text-sm text-gray-600 bg-white"
                  placeholder="https://..."
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="welcomeVideoUrl"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Welcome Video URL
              </label>
              <input
                type="url"
                id="welcomeVideoUrl"
                name="welcomeVideoUrl"
                value={formData.welcomeVideoUrl}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="https://..."
              />
            </div>

            <div>
              <p className="block text-sm font-medium text-gray-700 mb-1">Welcome Content</p>
              <RichTextEditor
                value={formData.welcomeContent}
                onChange={(welcomeContent) => setFormData((prev) => ({ ...prev, welcomeContent }))}
                placeholder="Welcome to the course..."
                minHeight={220}
              />
            </div>

            <div>
              <label
                htmlFor="featuredVideoUrl"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Featured Video URL
              </label>
              <input
                type="url"
                id="featuredVideoUrl"
                name="featuredVideoUrl"
                value={formData.featuredVideoUrl}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="https://..."
              />
            </div>
          </div>
        </section>

        {/* Section: Learning Details */}
        <section>
          <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Learning Details
          </h4>
          <div className="grid grid-cols-1 gap-4">
            <TagInput
              label="Learning Objectives"
              values={formData.learningObjectives}
              onChange={(v) => setFormData((p) => ({ ...p, learningObjectives: v }))}
              placeholder="e.g. Learn English grammar"
            />
            <TagInput
              label="Prerequisites"
              values={formData.prerequisites}
              onChange={(v) => setFormData((p) => ({ ...p, prerequisites: v }))}
              placeholder="e.g. Basic English reading"
            />
            <TagInput
              label="Target Audiences"
              values={formData.targetAudiences}
              onChange={(v) => setFormData((p) => ({ ...p, targetAudiences: v }))}
              placeholder="e.g. Foreign English speakers"
            />
          </div>
        </section>

        {/* Section: Course Agreement */}
        <section>
          <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Course Agreement
          </h4>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Agreement Text
            </label>
            <p className="text-xs text-gray-400 mb-2">
              Shown as a confirmation popup before a student joins this course. Leave empty to
              skip the popup.
            </p>
            <RichTextEditor
              value={formData.courseAgreementText}
              onChange={(html) => setFormData((p) => ({ ...p, courseAgreementText: html }))}
              placeholder="Enter the terms students must agree to before joining…"
              toolbar={TOOLBAR_BASIC}
            />
          </div>
        </section>

        {/* Section: Metadata (read-only) */}
        <section>
          <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Metadata
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="stripeProductId"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Stripe Product ID
              </label>
              <input
                type="text"
                id="stripeProductId"
                name="stripeProductId"
                value={formData.stripeProductId}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-base sm:text-sm"
                placeholder="prod_..."
              />
            </div>
            <div>
              <label
                htmlFor="mailingListId"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Mailing List ID
              </label>
              <input
                type="text"
                id="mailingListId"
                name="mailingListId"
                value={formData.mailingListId}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-base sm:text-sm"
                placeholder="e.g. list_..."
              />
            </div>
            {formData.slug && (
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Sign-up Link</label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono text-gray-600 truncate">
                    {`${window.location.origin}/courses/${formData.slug}`}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `${window.location.origin}/courses/${formData.slug}`
                      );
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="flex-shrink-0 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-100 text-gray-600 flex items-center gap-1.5 text-sm"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-green-600" />
                        <span className="text-green-600">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Created</label>
              <input
                type="text"
                value={new Date(course.createdAt).toLocaleString()}
                disabled
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-400 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Last Updated</label>
              <input
                type="text"
                value={new Date(course.updatedAt).toLocaleString()}
                disabled
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-400 text-base sm:text-sm"
              />
            </div>
          </div>
        </section>

        {/* Section: Course Experts Management */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
              Course Experts
            </h4>
          </div>
          <div className="space-y-4">
            {expertSuccess && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0" />
                <span className="text-green-700">{expertSuccess}</span>
              </div>
            )}

            {loadingCourseExperts ? (
              <div className="flex justify-center p-6 border border-gray-200 border-dashed rounded-lg">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              </div>
            ) : courseExperts.length > 0 ? (
              <div className="border border-gray-200 rounded-lg overflow-x-auto">
                <table className="min-w-full block md:table divide-y divide-gray-200 text-sm">
                  <thead className="hidden md:table-header-group bg-gray-50">
                    <tr>
                      <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Expert
                      </th>
                      <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Role
                      </th>
                      <th className="px-3 sm:px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group bg-white divide-y divide-gray-200">
                    {courseExperts.map((expert) => (
                      <tr key={expert.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 md:table-row md:p-0">
                        <td className="w-full min-w-0 md:w-auto md:px-6 md:py-3 md:whitespace-nowrap">
                          <div className="flex items-center">
                            {expert.expertProfile?.avatarUrl ? (
                              <img
                                className="h-8 w-8 rounded-full object-cover border border-gray-300"
                                src={expert.expertProfile.avatarUrl}
                                alt=""
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-medium border border-blue-200">
                                {expert.expertProfile?.displayName?.charAt(0) || "?"}
                              </div>
                            )}
                            <div className="ml-3 min-w-0">
                              <p className="text-sm font-medium text-gray-900">
                                {expert.expertProfile?.displayName || "Unknown Expert"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="flex-1 md:flex-none md:px-6 md:py-3 md:whitespace-nowrap">
                          {actionLoadingId === expert.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                          ) : (
                            <select
                              value={expert.role}
                              onChange={(e) =>
                                handleUpdateExpertRole(
                                  expert.id,
                                  e.target.value as "owner" | "support-expert"
                                )
                              }
                              className="w-full min-w-[120px] text-base sm:text-sm border border-gray-300 rounded-md px-2 py-1.5 bg-white shadow-sm focus:border-blue-500 focus:ring-blue-500"
                            >
                              <option value="owner">Owner</option>
                              <option value="support-expert">Support Expert</option>
                            </select>
                          )}
                        </td>
                        <td className="md:px-6 md:py-3 md:whitespace-nowrap text-right text-sm font-medium">
                          <button
                            type="button"
                            onClick={() => handleRemoveExpert(expert.id)}
                            disabled={actionLoadingId === expert.id}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 border border-gray-200 border-dashed rounded-lg bg-gray-50 text-center">
                <p className="text-sm text-gray-500 mb-1">No experts assigned yet.</p>
                <p className="text-xs text-gray-400">
                  Assign an expert below to let them manage or support this course.
                </p>
              </div>
            )}

            {/* Add New Expert Panel */}
            <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg">
              <h5 className="text-sm font-medium text-blue-900 mb-3 flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                Assign New Expert
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-blue-800 mb-1">
                    Search & Select Expert
                  </label>
                  <div ref={comboboxRef} className="relative">
                    {/* Combobox Input */}
                    <div className="relative">
                      <input
                        type="text"
                        role="combobox"
                        aria-expanded={showExpertDropdown}
                        value={
                          showExpertDropdown ? expertSearch : selectedExpertLabel || expertSearch
                        }
                        onChange={(e) => {
                          setExpertSearch(e.target.value);
                          setShowExpertDropdown(true);
                          // Clear selection if user is editing
                          if (selectedExpertProfileId) {
                            setSelectedExpertProfileId("");
                            setSelectedExpertLabel("");
                          }
                        }}
                        onFocus={() => {
                          setShowExpertDropdown(true);
                          if (selectedExpertLabel) {
                            setExpertSearch("");
                          }
                        }}
                        placeholder="Search by name or email…"
                        className="w-full px-3 py-2.5 pe-9 bg-white border border-blue-200 rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                      <div className="absolute top-1/2 right-3 -translate-y-1/2 flex items-center gap-1">
                        {loadingExpertsList && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                        )}
                        {selectedExpertProfileId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedExpertProfileId("");
                              setSelectedExpertLabel("");
                              setExpertSearch("");
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!loadingExpertsList && !selectedExpertProfileId && (
                          <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                        )}
                      </div>
                    </div>

                    {/* Combobox Dropdown */}
                    {showExpertDropdown && (
                      <div
                        className="absolute z-50 w-full mt-1 max-h-60 p-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-y-auto"
                        role="listbox"
                      >
                        {filteredExperts.length === 0 ? (
                          <div className="py-3 px-4 text-sm text-gray-500 text-center">
                            {loadingExpertsList
                              ? "Searching…"
                              : expertSearch.trim()
                                ? "No matching experts found"
                                : "Type to search for experts"}
                          </div>
                        ) : (
                          filteredExperts.map((u) => (
                            <div
                              key={u.expertProfile!.id}
                              role="option"
                              aria-selected={selectedExpertProfileId === u.expertProfile!.id}
                              className={`cursor-pointer py-2 px-3 w-full text-sm rounded-lg flex justify-between items-center ${
                                selectedExpertProfileId === u.expertProfile!.id
                                  ? "bg-blue-50 text-blue-800"
                                  : "text-gray-800 hover:bg-gray-100"
                              }`}
                              onClick={() => handleSelectExpert(u)}
                            >
                              <div>
                                <span className="font-medium">{u.expertProfile!.displayName}</span>
                                <span className="text-gray-500 ml-1.5 text-xs">{u.email}</span>
                              </div>
                              {selectedExpertProfileId === u.expertProfile!.id && (
                                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-blue-800 mb-1">Role</label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as "owner" | "support-expert")}
                    className="w-full px-3 py-2.5 bg-white border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base sm:text-sm"
                  >
                    <option value="owner">Owner (Full Access)</option>
                    <option value="support-expert">Support Expert (Messages & Feedback)</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddExpert}
                    disabled={!selectedExpertProfileId || actionLoadingId === "add"}
                    className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium flex items-center justify-center gap-2"
                  >
                    {actionLoadingId === "add" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      "Assign Expert"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section: Course Partners Management */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
              Course Partners
            </h4>
          </div>
          <div className="space-y-4">
            {partnerSuccess && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0" />
                <span className="text-green-700">{partnerSuccess}</span>
              </div>
            )}

            {loadingCoursePartners || loadingPartnerInvites ? (
              <div className="flex justify-center p-6 border border-gray-200 border-dashed rounded-lg">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              </div>
            ) : coursePartners.length > 0 || partnerInvites.length > 0 ? (
              <div className="border border-gray-200 rounded-lg overflow-x-auto">
                <table className="min-w-full block md:table divide-y divide-gray-200 text-sm">
                  <thead className="hidden md:table-header-group bg-gray-50">
                    <tr>
                      <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Partner
                      </th>
                      <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Role
                      </th>
                      <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-3 sm:px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group bg-white divide-y divide-gray-200">
                    {coursePartners.map((partner) => (
                      <tr key={`partner-${partner.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 md:table-row md:p-0">
                        <td className="w-full min-w-0 md:w-auto md:px-6 md:py-3 md:whitespace-nowrap">
                          <div className="flex items-center">
                            {partner.partnerProfile?.logoUrl ? (
                              <img
                                className="h-8 w-8 rounded-full object-cover border border-gray-300"
                                src={partner.partnerProfile.logoUrl}
                                alt=""
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-medium border border-blue-200">
                                {partner.partnerProfile?.orgName?.charAt(0) || "?"}
                              </div>
                            )}
                            <div className="ml-3 min-w-0">
                              <p className="text-sm font-medium text-gray-900">
                                {partner.partnerProfile?.orgName || "Unknown Partner"}
                              </p>
                              {partner.partnerProfile?.user?.email && (
                                <p className="text-xs text-gray-500 break-all">
                                  {partner.partnerProfile.user.email}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="flex-1 md:flex-none md:px-6 md:py-3 md:whitespace-nowrap">
                          {partnerActionLoadingId === partner.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                          ) : (
                            <select
                              value={partner.role}
                              onChange={(e) =>
                                handleUpdatePartnerRole(
                                  partner.id,
                                  e.target.value as PartnerCourseRole
                                )
                              }
                              className="w-full min-w-[120px] text-base sm:text-sm border border-gray-300 rounded-md px-2 py-1.5 bg-white shadow-sm focus:border-blue-500 focus:ring-blue-500"
                            >
                              <option value="owner">Owner</option>
                              <option value="partner">Partner</option>
                            </select>
                          )}
                        </td>
                        <td className="md:px-6 md:py-3 md:whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                            active
                          </span>
                        </td>
                        <td className="md:px-6 md:py-3 md:whitespace-nowrap text-right text-sm font-medium">
                          <button
                            type="button"
                            onClick={() => handleRemovePartner(partner.id)}
                            disabled={partnerActionLoadingId === partner.id}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {partnerInvites.map((invite) => (
                      <tr key={`invite-${invite.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 md:table-row md:p-0">
                        <td className="w-full min-w-0 md:w-auto md:px-6 md:py-3 md:whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                              <Mail className="w-4 h-4 text-gray-400" />
                            </div>
                            <p className="text-sm text-gray-900 break-all">{invite.email}</p>
                          </div>
                        </td>
                        <td className="flex-1 md:flex-none md:px-6 md:py-3 md:whitespace-nowrap capitalize text-gray-700">
                          {invite.partnerRole || "partner"}
                        </td>
                        <td className="md:px-6 md:py-3 md:whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                              invite.status === "accepted"
                                ? "bg-green-100 text-green-700"
                                : invite.status === "pending"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {invite.status}
                          </span>
                        </td>
                        <td className="md:px-6 md:py-3 md:whitespace-nowrap text-right">
                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              onClick={(e) => {
                                if (openPartnerInviteMenuId === invite.id) {
                                  setOpenPartnerInviteMenuId(null);
                                  setPartnerInviteMenuPosition(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                setPartnerInviteMenuPosition({
                                  top: rect.bottom + 4,
                                  right: window.innerWidth - rect.right,
                                });
                                setOpenPartnerInviteMenuId(invite.id);
                              }}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                            {openPartnerInviteMenuId === invite.id &&
                              partnerInviteMenuPosition &&
                              createPortal(
                                <>
                                  <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => {
                                      setOpenPartnerInviteMenuId(null);
                                      setPartnerInviteMenuPosition(null);
                                    }}
                                  />
                                  <div
                                    className="fixed z-50 w-36 bg-white border border-gray-200 rounded-lg shadow-lg py-1"
                                    style={{
                                      top: partnerInviteMenuPosition.top,
                                      right: partnerInviteMenuPosition.right,
                                    }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenPartnerInviteMenuId(null);
                                        setPartnerInviteMenuPosition(null);
                                        setInvitePendingRevocation(invite);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                      Revoke
                                    </button>
                                  </div>
                                </>,
                                document.body
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 border border-gray-200 border-dashed rounded-lg bg-gray-50 text-center">
                <p className="text-sm text-gray-500 mb-1">No partners assigned yet.</p>
                <p className="text-xs text-gray-400">
                  Assign an existing partner or invite a new one below.
                </p>
              </div>
            )}

            {/* Assign Existing Partner Panel */}
            <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg">
              <h5 className="text-sm font-medium text-blue-900 mb-3 flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                Assign Existing Partner
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-blue-800 mb-1">
                    Search & Select Partner
                  </label>
                  <div ref={partnerComboboxRef} className="relative">
                    <div className="relative">
                      <input
                        type="text"
                        role="combobox"
                        aria-expanded={showPartnerDropdown}
                        value={
                          showPartnerDropdown ? partnerSearch : selectedPartnerLabel || partnerSearch
                        }
                        onChange={(e) => {
                          setPartnerSearch(e.target.value);
                          setShowPartnerDropdown(true);
                          if (selectedPartnerProfileId) {
                            setSelectedPartnerProfileId("");
                            setSelectedPartnerLabel("");
                          }
                        }}
                        onFocus={() => {
                          setShowPartnerDropdown(true);
                          if (selectedPartnerLabel) {
                            setPartnerSearch("");
                          }
                        }}
                        placeholder="Search by org name or email…"
                        className="w-full px-3 py-2.5 pe-9 bg-white border border-blue-200 rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                      <div className="absolute top-1/2 right-3 -translate-y-1/2 flex items-center gap-1">
                        {loadingPartnersList && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                        )}
                        {selectedPartnerProfileId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPartnerProfileId("");
                              setSelectedPartnerLabel("");
                              setPartnerSearch("");
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!loadingPartnersList && !selectedPartnerProfileId && (
                          <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                        )}
                      </div>
                    </div>

                    {showPartnerDropdown && (
                      <div
                        className="absolute z-50 w-full mt-1 max-h-60 p-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-y-auto"
                        role="listbox"
                      >
                        {filteredPartners.length === 0 ? (
                          <div className="py-3 px-4 text-sm text-gray-500 text-center">
                            {loadingPartnersList
                              ? "Searching…"
                              : partnerSearch.trim()
                                ? "No matching partners found"
                                : "Type to search for partners"}
                          </div>
                        ) : (
                          filteredPartners.map((u) => (
                            <div
                              key={u.partnerProfile!.id}
                              role="option"
                              aria-selected={selectedPartnerProfileId === u.partnerProfile!.id}
                              className={`cursor-pointer py-2 px-3 w-full text-sm rounded-lg flex justify-between items-center ${
                                selectedPartnerProfileId === u.partnerProfile!.id
                                  ? "bg-blue-50 text-blue-800"
                                  : "text-gray-800 hover:bg-gray-100"
                              }`}
                              onClick={() => handleSelectPartner(u)}
                            >
                              <div>
                                <span className="font-medium">{u.partnerProfile!.orgName}</span>
                                <span className="text-gray-500 ml-1.5 text-xs">{u.email}</span>
                              </div>
                              {selectedPartnerProfileId === u.partnerProfile!.id && (
                                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-blue-800 mb-1">Role</label>
                  <select
                    value={selectedPartnerRole}
                    onChange={(e) => setSelectedPartnerRole(e.target.value as PartnerCourseRole)}
                    className="w-full px-3 py-2.5 bg-white border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base sm:text-sm"
                  >
                    <option value="owner">Owner (Full Access)</option>
                    <option value="partner">Partner</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddPartner}
                    disabled={!selectedPartnerProfileId || partnerActionLoadingId === "add"}
                    className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium flex items-center justify-center gap-2"
                  >
                    {partnerActionLoadingId === "add" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      "Assign Partner"
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Invite New Partner by Email Panel */}
            <div className="bg-purple-50 border border-purple-100 p-4 rounded-lg">
              <h5 className="text-sm font-medium text-purple-900 mb-3 flex items-center gap-2">
                <Mail className="w-4 h-4" />
                Invite Partner by Email
              </h5>
              <p className="text-xs text-purple-800 mb-3">
                For partners who don&apos;t have a Dream Trainer account yet. They&apos;ll receive
                an email invite to sign up and complete partner onboarding.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-purple-800 mb-1">Email</label>
                  <input
                    type="email"
                    value={partnerEmailInput}
                    onChange={(e) => setPartnerEmailInput(e.target.value)}
                    placeholder="partner@example.com"
                    className="w-full px-3 py-2.5 bg-white border border-purple-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-base sm:text-sm text-gray-900 placeholder:text-gray-400"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-purple-800 mb-1">Role</label>
                  <select
                    value={partnerInviteRole}
                    onChange={(e) => setPartnerInviteRole(e.target.value as PartnerCourseRole)}
                    className="w-full px-3 py-2.5 bg-white border border-purple-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-base sm:text-sm"
                  >
                    <option value="owner">Owner (Full Access)</option>
                    <option value="partner">Partner</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <button
                    type="button"
                    onClick={handleInvitePartners}
                    disabled={!isValidEmail(partnerEmailInput.trim()) || isInvitingPartners}
                    className="w-full px-4 py-2.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium flex items-center justify-center gap-2"
                  >
                    {isInvitingPartners ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      "Invite Partner"
                    )}
                  </button>
                </div>
                <div className="md:col-span-2">
                  <button
                    type="button"
                    onClick={() => setIsInvitePartnerModalOpen(true)}
                    className="w-full px-4 py-2.5 bg-white border border-purple-300 text-purple-700 rounded-lg hover:bg-purple-100 text-sm font-medium"
                  >
                    Add Details
                  </button>
                </div>
              </div>
              <p className="text-xs text-purple-700 mt-2">
                Already know this partner? Use{" "}
                <span className="font-medium">Add Details</span> to prefill their name, org, and
                bio so they only need to verify it during onboarding.
              </p>
            </div>

            <InvitePartnerModal
              isOpen={isInvitePartnerModalOpen}
              onClose={() => setIsInvitePartnerModalOpen(false)}
              courseId={course.id || ""}
              onInvited={(invite) => {
                setPartnerInvites((prev) => [...prev, invite]);
                setPartnerSuccess("Partner invitation sent successfully.");
                setTimeout(() => setPartnerSuccess(null), 3000);
                toast.success("Partner invitation sent", { description: invite.email });
              }}
            />

            <RevokeInviteModal
              courseId={course.id || ""}
              invite={invitePendingRevocation}
              onClose={() => setInvitePendingRevocation(null)}
              onRevoked={(inviteId) => {
                setPartnerInvites((prev) => prev.filter((i) => i.id !== inviteId));
              }}
            />
          </div>
        </section>

        {/* Section: Course Levels Management */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
              Course Levels
            </h4>
          </div>
          <div className="space-y-4">
            {levelSuccess && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0" />
                <span className="text-green-700">{levelSuccess}</span>
              </div>
            )}

            {loadingCourseLevels ? (
              <div className="flex justify-center p-6 border border-gray-200 border-dashed rounded-lg">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              </div>
            ) : courseLevels.length > 0 ? (
              <div className="border border-gray-200 rounded-lg divide-y divide-gray-200">
                {courseLevels.map((level, index) => (
                  <div key={level.id} className="flex items-center gap-4 px-4 py-3">
                    <div className="flex flex-col items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleMoveLevel(level.id, "up")}
                        disabled={index === 0 || reorderingLevelId !== null}
                        className="text-gray-400 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed p-1.5 sm:p-0.5"
                        title="Move up"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLevel(level.id, "down")}
                        disabled={index === courseLevels.length - 1 || reorderingLevelId !== null}
                        className="text-gray-400 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed p-1.5 sm:p-0.5"
                        title="Move down"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    <Layers className="w-4 h-4 text-blue-400 flex-shrink-0" />

                    <div className="flex-1 min-w-0">
                      {editingLevelId === level.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingLevelName}
                          onChange={(e) => setEditingLevelName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveLevelName(level.id);
                            } else if (e.key === "Escape") {
                              handleCancelEditLevel();
                            }
                          }}
                          onBlur={() => handleSaveLevelName(level.id)}
                          className="w-full px-2 py-1 border border-blue-300 rounded-md text-base sm:text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartEditLevel(level)}
                          className="text-sm font-medium text-gray-900 hover:text-blue-600 text-left truncate"
                        >
                          {level.name}
                        </button>
                      )}
                    </div>

                    {levelActionLoadingId === level.id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-gray-400 flex-shrink-0" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setLevelPendingDeletion(level)}
                        disabled={reorderingLevelId !== null}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors flex-shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 border border-gray-200 border-dashed rounded-lg bg-gray-50 text-center">
                <p className="text-sm text-gray-500 mb-1">No levels yet.</p>
                <p className="text-xs text-gray-400">
                  Add a level below to let students be assigned a rank or tier in this course.
                </p>
              </div>
            )}

            {/* Add New Level Panel */}
            <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg">
              <h5 className="text-sm font-medium text-blue-900 mb-3 flex items-center gap-2">
                <Plus className="w-4 h-4" />
                Add Level
              </h5>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={newLevelName}
                  onChange={(e) => setNewLevelName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddLevel();
                    }
                  }}
                  placeholder="e.g. Beginner"
                  className="flex-1 px-3 py-2.5 bg-white border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddLevel}
                  disabled={!newLevelName.trim() || levelActionLoadingId === "add"}
                  className="px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium flex items-center justify-center gap-2 flex-shrink-0"
                >
                  {levelActionLoadingId === "add" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    "Add Level"
                  )}
                </button>
              </div>
            </div>

            <DeleteCourseLevelModal
              courseId={course.id || ""}
              level={levelPendingDeletion}
              otherLevels={courseLevels.filter((l) => l.id !== levelPendingDeletion?.id)}
              onClose={() => setLevelPendingDeletion(null)}
              onDeleted={handleLevelDeleted}
            />
          </div>
        </section>

        {/* Action Buttons */}
        {/* Sticky on mobile so Save is always reachable on this long form */}
        <div className="sticky bottom-0 z-10 -mx-4 -mb-4 px-4 py-3 bg-white/95 backdrop-blur border-t border-gray-200 rounded-b-lg flex items-center justify-end gap-3 sm:static sm:mx-0 sm:mb-0 sm:px-0 sm:pb-0 sm:pt-4 sm:bg-transparent sm:backdrop-blur-none sm:border-gray-100 sm:rounded-none">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 sm:flex-none px-4 py-2 text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 focus:ring-2 focus:ring-gray-500"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!isFormValid || loading}
            className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </form>
    </motion.div>
  );
};

export default CourseEditor;
