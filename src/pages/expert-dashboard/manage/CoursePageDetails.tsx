import { useState, useEffect, useRef } from "react";
import { Check, Upload, ImageIcon, Loader2, AlertCircle } from "lucide-react";
import { useExpertDashboardContext } from "../../../contexts";
import { updateCourse, uploadCourseImage } from "../../../services/api/modules";
import RichTextEditor, { TOOLBAR_BASIC } from "../../../components/RichTextEditor";

export default function CoursePageDetails() {
  const { course, patchCourse } = useExpertDashboardContext();
  const [imageUrl, setImageUrl] = useState(course?.imageUrl ?? "");
  const [featuredVideoUrl, setFeaturedVideoUrl] = useState(course?.featuredVideoUrl ?? "");
  const [courseAgreementText, setCourseAgreementText] = useState(
    course?.courseAgreementText ?? ""
  );
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Image upload state
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Synced per field, so an image upload (which patches course.imageUrl) doesn't
  // wipe unsaved edits to the video URL or agreement text.
  useEffect(() => setImageUrl(course?.imageUrl ?? ""), [course?.imageUrl]);
  useEffect(() => setFeaturedVideoUrl(course?.featuredVideoUrl ?? ""), [course?.featuredVideoUrl]);
  useEffect(
    () => setCourseAgreementText(course?.courseAgreementText ?? ""),
    [course?.courseAgreementText]
  );

  // Uploading saves the image to the course server-side straight away.
  const handleImageUpload = async (file: File) => {
    if (!course || !file.type.startsWith("image/")) return;
    setImageUploading(true);
    setImageUploadError(null);
    try {
      const updated = await uploadCourseImage(course.id, file);
      const newUrl = updated.imageUrl || "";
      setImageUrl(newUrl);
      patchCourse({ imageUrl: newUrl || null });
    } catch (err) {
      setImageUploadError((err as { message?: string })?.message || "Upload failed");
    } finally {
      setImageUploading(false);
    }
  };

  const openFilePicker = () => {
    if (!imageUploading) imageInputRef.current?.click();
  };

  const handleSave = async () => {
    if (!course) return;

    setIsSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await updateCourse(course.id, {
        imageUrl: imageUrl || null,
        featuredVideoUrl: featuredVideoUrl || null,
        courseAgreementText: courseAgreementText || null,
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save course details");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
      <div className="space-y-6">
        <div className="space-y-4">
          <div>
            <p className="block text-sm font-bold text-gray-900">Course Image</p>
            <p className="mt-1 text-sm text-gray-500">Upload an image to represent your course.</p>
          </div>

          {/* Hidden file input */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) await handleImageUpload(file);
              // Reset so the same file can be re-selected
              e.target.value = "";
            }}
          />

          {/* Dropzone */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload course image"
            aria-busy={imageUploading}
            onClick={openFilePicker}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openFilePicker();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              const file = e.dataTransfer.files[0];
              if (file && !imageUploading) handleImageUpload(file);
            }}
            className={`relative flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed transition-colors select-none ${
              isDraggingOver
                ? "border-purple-500 bg-purple-50"
                : "border-gray-300 bg-gray-50 hover:border-purple-400 hover:bg-purple-50/40"
            } ${imageUploading ? "cursor-not-allowed opacity-70" : "cursor-pointer"} ${
              imageUrl ? "min-h-[120px]" : "min-h-[140px]"
            }`}
          >
            {imageUrl ? (
              /* Preview mode */
              <div className="flex items-center gap-4 w-full p-4">
                <img
                  src={imageUrl}
                  alt="Course thumbnail"
                  className="w-24 h-24 object-cover rounded-lg border border-gray-200 flex-shrink-0 shadow-sm"
                  onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-700 truncate">Current image</p>
                  <p className="text-xs text-gray-400 mt-0.5 truncate">{imageUrl}</p>
                  <p className="text-xs text-purple-600 mt-2 font-medium">
                    {imageUploading ? "Uploading…" : "Click or drag to replace"}
                  </p>
                </div>
                {imageUploading && (
                  <Loader2 className="w-5 h-5 animate-spin text-purple-500 flex-shrink-0" />
                )}
              </div>
            ) : (
              /* Empty state */
              <div className="flex flex-col items-center gap-2 py-8 px-4 text-center">
                {imageUploading ? (
                  <>
                    <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
                    <p className="text-sm text-purple-600 font-medium">Uploading image…</p>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                      {isDraggingOver ? (
                        <ImageIcon className="w-6 h-6 text-purple-500" />
                      ) : (
                        <Upload className="w-6 h-6 text-purple-500" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-700">
                        {isDraggingOver ? "Drop image here" : "Upload course image"}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Drag &amp; drop or{" "}
                        <span className="text-purple-600 font-medium">browse</span> · PNG, JPG,
                        WEBP
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Upload error */}
          {imageUploadError && (
            <p className="text-xs text-red-600 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              {imageUploadError}
            </p>
          )}

          {/* Manual URL override */}
          <div>
            <label htmlFor="image-url" className="block text-xs text-gray-400 mb-1">
              Or paste an image URL directly
            </label>
            <input
              type="url"
              id="image-url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://example.com/image.jpg"
              className="block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-purple-500 focus:ring-purple-500"
            />
          </div>
        </div>

        <div className="w-full border-t border-gray-100"></div>

        <div className="space-y-4">
          <div>
            <label htmlFor="featured-video-url" className="block text-sm font-bold text-gray-900">
              Featured Video URL
            </label>
            <p className="mt-1 text-sm text-gray-500">
              Add a featured video URL to introduce your course.
            </p>
          </div>

          <input
            type="url"
            id="featured-video-url"
            value={featuredVideoUrl}
            onChange={(e) => setFeaturedVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className="block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-purple-500 focus:ring-purple-500"
          />
        </div>

        <div className="w-full border-t border-gray-100"></div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-gray-900">Course Agreement</label>
            <p className="mt-1 text-sm text-gray-500">
              Shown as a confirmation popup before a student joins this course. Leave empty to
              skip the popup.
            </p>
          </div>

          <RichTextEditor
            value={courseAgreementText}
            onChange={setCourseAgreementText}
            placeholder="Enter the terms students must agree to before joining…"
            toolbar={TOOLBAR_BASIC}
          />
        </div>

        <div className="pt-2">
          {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
          {success && (
            <p className="flex items-center gap-1.5 text-sm text-green-600 mb-4">
              <Check className="size-4" />
              Course details saved successfully
            </p>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="py-2.5 px-5 text-sm font-medium rounded-lg bg-purple-600 text-white hover:bg-purple-700 focus:outline-none focus:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
