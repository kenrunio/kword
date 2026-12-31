; Kword is offered under "Open with" for these files. Word stays the program that opens them.
!macro customInstall
  ; the entries the program left under its earlier name, AI Writer
  DeleteRegKey SHCTX "Software\Classes\AIWriter.Document"
  DeleteRegValue SHCTX "Software\Classes\.docx\OpenWithProgids" "AIWriter.Document"
  DeleteRegValue SHCTX "Software\Classes\.md\OpenWithProgids" "AIWriter.Document"
  DeleteRegValue SHCTX "Software\Classes\.pdf\OpenWithProgids" "AIWriter.Document"
  DeleteRegValue SHCTX "Software\Classes\.txt\OpenWithProgids" "AIWriter.Document"
  WriteRegStr SHCTX "Software\Classes\Kword.Document" "" "Kword document"
  WriteRegStr SHCTX "Software\Classes\Kword.Document\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\Kword.Document\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\Classes\.docx\OpenWithProgids" "Kword.Document" ""
  WriteRegStr SHCTX "Software\Classes\.md\OpenWithProgids" "Kword.Document" ""
  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "Kword.Document" ""
  WriteRegStr SHCTX "Software\Classes\.txt\OpenWithProgids" "Kword.Document" ""
  ; Windows redraws its icons, so the taskbar and desktop drop the picture kept from an earlier version
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro customUnInstall
  DeleteRegKey SHCTX "Software\Classes\Kword.Document"
  DeleteRegValue SHCTX "Software\Classes\.docx\OpenWithProgids" "Kword.Document"
  DeleteRegValue SHCTX "Software\Classes\.md\OpenWithProgids" "Kword.Document"
  DeleteRegValue SHCTX "Software\Classes\.pdf\OpenWithProgids" "Kword.Document"
  DeleteRegValue SHCTX "Software\Classes\.txt\OpenWithProgids" "Kword.Document"
!macroend
