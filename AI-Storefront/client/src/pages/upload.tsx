import { useState, useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Upload as UploadIcon, FileText, CheckCircle, XCircle, Info } from "lucide-react";
import type { FileUploadResult } from "@shared/schema";

export default function Upload() {
  const { toast } = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [singleContent, setSingleContent] = useState("");
  const [singleFileName, setSingleFileName] = useState("");
  const [uploadResults, setUploadResults] = useState<FileUploadResult | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch("/api/products/upload", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error("Upload failed");
      }
      return response.json() as Promise<FileUploadResult>;
    },
    onSuccess: (data) => {
      setUploadResults(data);
      setFiles([]);
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({
        title: "Upload completed",
        description: `${data.parsed} files processed successfully`,
      });
    },
    onError: () => {
      toast({ title: "Upload failed", variant: "destructive" });
    },
  });

  const singleUploadMutation = useMutation({
    mutationFn: async ({ fileName, content }: { fileName: string; content: string }) => {
      return apiRequest("POST", "/api/products/single", { fileName, content });
    },
    onSuccess: () => {
      setSingleContent("");
      setSingleFileName("");
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Product added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add product", variant: "destructive" });
    },
  });

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    const droppedFiles = Array.from(e.dataTransfer.files).filter(
      (file) => file.name.endsWith(".txt")
    );
    setFiles((prev) => [...prev, ...droppedFiles]);
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files).filter(
        (file) => file.name.endsWith(".txt")
      );
      setFiles((prev) => [...prev, ...selectedFiles]);
    }
  };

  const handleBulkUpload = () => {
    if (files.length === 0) return;
    
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });
    uploadMutation.mutate(formData);
  };

  const handleSingleUpload = () => {
    if (!singleFileName || !singleContent) return;
    singleUploadMutation.mutate({ fileName: singleFileName, content: singleContent });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-page-title">Upload Products</h1>
        <p className="text-muted-foreground mt-1">
          Add new cookie files to your inventory
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            File Format Guide
          </CardTitle>
          <CardDescription>
            Cookie files should follow this naming pattern
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-muted p-4 rounded-md font-mono text-sm">
            [email@example.com] Credits[123456] Plan[Premium+].txt
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            The bot will automatically parse email, credits, and plan type from the filename.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UploadIcon className="h-5 w-5" />
              Bulk Upload
            </CardTitle>
            <CardDescription>
              Upload multiple cookie files at once
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                dragActive
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <UploadIcon className="mx-auto h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-muted-foreground">
                Drag and drop .txt files here, or
              </p>
              <label htmlFor="file-upload">
                <Button variant="outline" className="mt-2" asChild>
                  <span>Browse Files</span>
                </Button>
                <input
                  id="file-upload"
                  type="file"
                  multiple
                  accept=".txt"
                  onChange={handleFileInput}
                  className="hidden"
                  data-testid="input-file-upload"
                />
              </label>
            </div>

            {files.length > 0 && (
              <div className="space-y-2">
                <Label>Selected Files ({files.length})</Label>
                <div className="max-h-48 overflow-y-auto space-y-2">
                  {files.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-muted p-2 rounded-md text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 flex-shrink-0" />
                        <span className="truncate">{file.name}</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeFile(index)}
                        className="flex-shrink-0"
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Button
              onClick={handleBulkUpload}
              disabled={files.length === 0 || uploadMutation.isPending}
              className="w-full"
              data-testid="button-bulk-upload"
            >
              {uploadMutation.isPending ? (
                <>
                  <Progress value={50} className="w-16 mr-2" />
                  Uploading...
                </>
              ) : (
                <>
                  <UploadIcon className="h-4 w-4 mr-2" />
                  Upload {files.length} File{files.length !== 1 ? "s" : ""}
                </>
              )}
            </Button>

            {uploadResults && (
              <div className="p-4 bg-muted rounded-md space-y-2">
                <div className="flex items-center gap-2 text-chart-2">
                  <CheckCircle className="h-4 w-4" />
                  <span>{uploadResults.parsed} files parsed successfully</span>
                </div>
                {uploadResults.failed > 0 && (
                  <div className="flex items-center gap-2 text-destructive">
                    <XCircle className="h-4 w-4" />
                    <span>{uploadResults.failed} files failed</span>
                  </div>
                )}
                {uploadResults.errors.length > 0 && (
                  <div className="text-xs text-muted-foreground mt-2">
                    {uploadResults.errors.slice(0, 3).map((err, i) => (
                      <p key={i}>{err}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Single Upload
            </CardTitle>
            <CardDescription>
              Add a single product manually
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fileName">File Name</Label>
              <input
                id="fileName"
                type="text"
                placeholder="[email@example.com] Credits[123456] Plan[Premium+].txt"
                value={singleFileName}
                onChange={(e) => setSingleFileName(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm font-mono"
                data-testid="input-single-filename"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Cookie Content</Label>
              <Textarea
                id="content"
                placeholder="Paste cookie content here..."
                value={singleContent}
                onChange={(e) => setSingleContent(e.target.value)}
                rows={8}
                className="font-mono text-sm"
                data-testid="input-single-content"
              />
            </div>
            <Button
              onClick={handleSingleUpload}
              disabled={!singleFileName || !singleContent || singleUploadMutation.isPending}
              className="w-full"
              data-testid="button-single-upload"
            >
              {singleUploadMutation.isPending ? "Adding..." : "Add Product"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
