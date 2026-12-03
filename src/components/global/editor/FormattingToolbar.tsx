"use client"

import { Button } from "@/components/ui/button"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { sanitizeLinkUrl } from "@/lib/sanitize"
import { useEditor } from "@/contexts/EditorContext"
import { useSlideStore } from "@/store/useSlideStore"
import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    Bold,
    Grid3x3,
    Italic,
    Link,
    List,
    ListOrdered,
    Redo,
    Underline,
    Undo,
} from "lucide-react"
import React from "react"
import { toast } from "sonner"

export const FormattingToolbar: React.FC = () => {
    const { currentTheme, showGrid, setShowGrid } = useSlideStore()
    const { applyFormatting, undo, redo } = useEditor()
    const [fontSize, setFontSize] = React.useState("16")
    const [fontFamily, setFontFamily] = React.useState("Inter")

    const fontSizes = ["8", "10", "12", "14", "16", "18", "20", "24", "28", "32", "36", "48", "64", "72"]
    const fontFamilies = ["Inter", "Arial", "Times New Roman", "Georgia", "Courier New", "Comic Sans MS", "Roboto", "Open Sans"]

    const handleFontSizeChange = (value: string) => {
        setFontSize(value)
        applyFormatting("fontSize", value)
        toast.success(`Font size: ${value}px`)
    }

    const handleFontFamilyChange = (value: string) => {
        setFontFamily(value)
        applyFormatting("fontFamily", value)
        toast.success(`Font: ${value}`)
    }

    const handleFormatClick = (format: string, label: string) => {
        applyFormatting(format)
        toast.success(label)
    }

    const handleInsertLink = () => {
        const selection = window.getSelection()
        if (!selection || selection.toString().length === 0) {
            toast.error("Please select text first")
            return
        }

        const url = prompt("Enter URL (e.g., https://example.com):")
        if (url) {
            const safeUrl = sanitizeLinkUrl(url)
            if (!safeUrl) {
                toast.error("Please enter a valid http(s) or mailto URL")
                return
            }
            document.execCommand('createLink', false, safeUrl)
            toast.success("Link added")
        }
    }

    return (
        <TooltipProvider>
            <div
                className="fixed top-16 left-0 right-0 z-40 flex items-center gap-2 p-2 border-b"
                style={{
                    backgroundColor: currentTheme.navbarColor || currentTheme.backgroundColor,
                    color: currentTheme.accentColor,
                }}
            >
                {/* Font Family */}
                <Select value={fontFamily} onValueChange={handleFontFamilyChange}>
                    <SelectTrigger className="w-[140px] h-8">
                        <SelectValue placeholder="Font" />
                    </SelectTrigger>
                    <SelectContent>
                        {fontFamilies.map((font) => (
                            <SelectItem key={font} value={font}>
                                <span style={{ fontFamily: font }}>{font}</span>
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                {/* Font Size */}
                <Select value={fontSize} onValueChange={handleFontSizeChange}>
                    <SelectTrigger className="w-[70px] h-8">
                        <SelectValue placeholder="Size" />
                    </SelectTrigger>
                    <SelectContent>
                        {fontSizes.map((size) => (
                            <SelectItem key={size} value={size}>
                                {size}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Separator orientation="vertical" className="h-6" />

                {/* Undo/Redo */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => { undo(); toast.success("Undo") }}
                        >
                            <Undo className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Undo (Ctrl+Z)</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => { redo(); toast.success("Redo") }}
                        >
                            <Redo className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Redo (Ctrl+Y)</TooltipContent>
                </Tooltip>

                <Separator orientation="vertical" className="h-6" />

                {/* Text Formatting */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("bold", "Bold")}
                        >
                            <Bold className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Bold (Ctrl+B)</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("italic", "Italic")}
                        >
                            <Italic className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Italic (Ctrl+I)</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("underline", "Underline")}
                        >
                            <Underline className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Underline (Ctrl+U)</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={handleInsertLink}
                        >
                            <Link className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Insert Link (Ctrl+K)</TooltipContent>
                </Tooltip>

                <Separator orientation="vertical" className="h-6" />

                {/* Alignment */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("alignLeft", "Left align")}
                        >
                            <AlignLeft className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Align Left</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("alignCenter", "Center align")}
                        >
                            <AlignCenter className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Align Center</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("alignRight", "Right align")}
                        >
                            <AlignRight className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Align Right</TooltipContent>
                </Tooltip>

                <Separator orientation="vertical" className="h-6" />

                {/* Lists */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("bulletList", "Bullet list")}
                        >
                            <List className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Bullet List</TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleFormatClick("numberedList", "Numbered list")}
                        >
                            <ListOrdered className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Numbered List</TooltipContent>
                </Tooltip>

                <Separator orientation="vertical" className="h-6" />

                {/* Grid Toggle */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant={showGrid ? "default" : "ghost"}
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => {
                                setShowGrid(!showGrid)
                                toast.success(showGrid ? "Grid hidden" : "Grid visible")
                            }}
                        >
                            <Grid3x3 className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Toggle Grid (Ctrl+G)</TooltipContent>
                </Tooltip>
            </div>
        </TooltipProvider>
    )
}
