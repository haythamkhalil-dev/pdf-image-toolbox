// PDF & Image Toolbox: the page shell. Everything runs in the browser.
// Each tool has its own file, such as merge.js, and shared.js has what they have in common.
// The work itself is in pdf-work.js and image-work.js.
//
// 1. Text      every word of the interface, in English and Arabic
// 2. Language  choosing, saving and showing it
// 3. Tools     showing the tool named in the address, such as #merge
// 4. Start

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Text. Both languages must have the same keys (tests.js checks this).
  //    The Arabic was reviewed by the maintainer, so don't change it without asking.
  //    {n} and the like are filled in by say(). A text that changes with a number has one
  //    version per plural form: English has two, Arabic has more.
  // ---------------------------------------------------------------------------

  const TEXT = {
    en: {
      appName: "PDF & Image Toolbox",
      navLabel: "Tools",
      mergeTab: "Merge",
      splitTab: "Split",
      pagesTab: "Pages",
      numbersTab: "Page numbers",
      watermarkTab: "Watermark",
      passwordTab: "Password",
      compressTab: "Compress",
      imagesTab: "Images to PDF",
      exportTab: "PDF to images",
      resizeTab: "Resize images",
      detailsTab: "File details",
      mergeTitle: "Merge PDFs",
      mergeLead: "Join several PDFs into one. Your files are safe and never leave this device.",
      mergeEmpty: "No files yet. Add two or more PDFs, then put them in order.",
      mergeDrop: "You can also drag and drop them here.",
      stripLabel: "Pages of the merged PDF",
      filesLabel: "Files, in order",
      addPdfs: "Add PDFs",
      mergeGo: "Merge and download",
      removeAll: "Remove all",
      pages: { one: "1 page", other: "{n} pages" },
      pageRange: { one: "page {from}", other: "pages {from}\u2013{to}" },
      sizeKB: "{size}\u00a0KB",
      sizeMB: "{size}\u00a0MB",
      fileFacts: "{pages}, {size}",
      opening: "Opening\u2026",
      stripLocked: "locked",
      moveUp: "Move {name} up",
      moveDown: "Move {name} down",
      remove: "Remove {name}",
      moved: "{name} is now number {n} of {total}.",
      added: { one: "1 file added.", other: "{n} files added." },
      removed: "{name} removed.",
      removedAll: "All files removed.",
      lockedFile: "This file is locked with a password.",
      password: "Password",
      unlock: "Unlock",
      wrongPassword: "That password didn't work. Check it and try again.",
      unlocked: "{name} is unlocked.",
      noteIncomplete: "This file is damaged. Some of its pages are missing or blank.",
      noteProtected: "The new PDF won't have this file's password or limits.",
      noteSigned: "This file is signed. The signature may still show, but it won't be valid in the new PDF.",
      noteAttachments: "Files attached to this PDF won't be in the new PDF.",
      errorNotPdf: "{name} wasn't added, because it isn't a PDF.",
      errorDamaged: "{name} wasn't added, because it's damaged. Try to get a new copy of it.",
      errorUnreadable: "{name} couldn't be read. It may have been moved, or be too large for this device.",
      errorNoLibrary: "{name} wasn't added, because part of this page didn't load. Check your connection and try again.",
      errorStillLocked: "Enter the password for {name}, or remove it.",
      errorMerge: "The PDFs couldn't be merged. They may be too large for this device. Try fewer files at a time.",
      needMore: "Add one more PDF to merge.",
      merging: "Merging\u2026",
      mergingFile: "Merging file {n} of {total}\u2026",
      mergingEnd: "Putting the PDF together\u2026",
      pdfReady: "Your PDF is ready: {pages}, {size}.",
      downloadAgain: "Download it again",
      share: "Share",
      splitTitle: "Split a PDF",
      splitLead: "Save the pages you need as a new PDF. Your file is safe and never leaves this device.",
      splitEmpty: "No file yet. Choose a PDF, then type the pages to keep.",
      splitDrop: "You can also drag and drop it here.",
      splitStrip: "Pages you're keeping",
      splitStripAll: "All pages of this PDF",
      splitPages: "Pages to keep",
      splitHint: "For example 1-3, 5, 8-10. The pages come out in the order you type them.",
      splitHintAll: "Leave this empty for all pages, or type some of them, such as 1\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010.",
      splitInto: "Save the pages in",
      intoOne: "One PDF",
      intoRanges: "A PDF for each range",
      intoPages: "A PDF for each page",
      splitGo: "Split and download",
      choosePdf: "Choose a PDF",
      chooseOther: "Choose another PDF",
      fileOpened: "{name} is open: {pages}.",
      sumNothing: "Type the pages to keep, and they'll show here.",
      sumPdf: { one: "The new PDF will have 1 page.", other: "The new PDF will have {n} pages." },
      sumZip: { one: "You'll get 1 PDF in a ZIP file.", other: "You'll get {n} PDFs in one ZIP file." },
      noteRepeated: "Pages you typed twice are in it once.",
      moreRanges: { one: "1 more page range", other: "{n} more page ranges" },
      errorEmpty: "Type the pages to keep first, for example 1-3, 5, 8-10.",
      errorPages: "{text} isn't a page or a range. Write pages like this: 1-3, 5, 8-10.",
      errorNoPage: "There is no page {page}. This PDF has {pages}.",
      errorBackwards: "{text} is the wrong way around. Write {better} instead.",
      errorOneFile: "Split takes one PDF at a time, so only the first file was used.",
      errorSplit: "The PDF couldn't be split. It may be too large for this device. Try fewer pages at a time.",
      errorNoZip: "The ZIP file couldn't be made, because part of this page didn't load. Check your connection and try again.",
      splitting: "Splitting\u2026",
      splittingPdf: "Making PDF {n} of {total}\u2026",
      pdfs: { one: "1 PDF", other: "{n} PDFs" },
      zipReady: "Your ZIP file is ready: {pdfs}, {size}.",
      pagesTitle: "Organize pages",
      pagesLead: "Rotate, delete or move the pages of a PDF. Your file is safe and never leaves this device.",
      pagesEmpty: "No file yet. Choose a PDF to see its pages.",
      pagesHint: "Select pages to rotate, delete or move them. You can also hold a page and drag it.",
      pagesSelected: { one: "1 page selected.", other: "{n} pages selected." },
      selectAll: "Select all",
      selectNone: "Select none",
      undo: "Undo",
      turnLeft: "Rotate left",
      turnRight: "Rotate right",
      deletePages: "Delete",
      moveTo: "Move to",
      moveEarlier: "Move one place earlier",
      moveLater: "Move one place later",
      pageNow: "Page {n}",
      pageWas: "Page {n}, was page {old}",
      pagesTurned: { one: "1 page rotated.", other: "{n} pages rotated." },
      pagesDeleted: { one: "1 page deleted.", other: "{n} pages deleted." },
      pagesMoved: { one: "The page is now page {to} of {total}.", other: "{n} pages moved. The first one is now page {to} of {total}." },
      undone: "The last change is undone.",
      noteNoPictures: "The pages can't be shown here, so you see their numbers instead.",
      errorAllPages: "You can't delete all pages. At least one has to stay.",
      errorNothing: "Nothing is changed yet. Select a page first, then rotate, delete or move it.",
      errorOnePdf: "This works with one PDF at a time, so only the first file was used.",
      numbersTitle: "Add page numbers",
      numbersLead: "Put a number on every page of a PDF, or only on some. Your file is safe and never leaves this device.",
      numbersEmpty: "No file yet. Choose a PDF, and see how its pages look with numbers.",
      numbersGo: "Add numbers and download",
      numberPlace: "Place on the page",
      placeTopLeft: "Top left",
      placeTopCenter: "Top center",
      placeTopRight: "Top right",
      placeBottomLeft: "Bottom left",
      placeBottomCenter: "Bottom center",
      placeBottomRight: "Bottom right",
      numberStyle: "Style",
      textSize: "Text size",
      textSmall: "Small",
      textMedium: "Medium",
      textLarge: "Large",
      firstNumber: "First number",
      skipFirst: "Don't number the first page",
      numbersHint: "Leave this empty for all pages, or type some of them, such as 1\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010.",
      sumNumbers: { one: "1 page gets a number: {from}.", other: "{n} pages get a number, from {from} to {to}." },
      sumNoNumbers: "No page gets a number.",
      numberTaken: "On page {page}, there is already something in this place. Choose another place, or leave this page out.",
      errorFirst: "Type a whole number, such as 1.",
      errorNumbers: "The numbers couldn't be added to {name}. It may be too large for this device.",
      watermarkTitle: "Add a watermark",
      watermarkLead: "Write a text across the pages of a PDF, such as who a copy is for. Your file is safe and never leaves this device.",
      watermarkEmpty: "No file yet. Choose a PDF, and see how its pages look with a watermark.",
      watermarkGo: "Add watermark and download",
      watermarkText: "Text",
      watermarkWho: "On a copy of your ID document, say who it's for, such as: Only for the rental application.",
      readyTexts: "Texts to choose from",
      wordCopy: "COPY",
      wordDraft: "DRAFT",
      wordSecret: "CONFIDENTIAL",
      onEachPage: "On each page",
      markOnce: "Once",
      markRepeated: "Repeated",
      color: "Color",
      colorGray: "Gray",
      colorRed: "Red",
      colorBlue: "Blue",
      strength: "Strength",
      strengthLight: "Light",
      strengthMedium: "Medium",
      strengthStrong: "Strong",
      markedPages: "Leave this empty for all pages, or type some of them, such as 1\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010.",
      asImages: "Make the watermark harder to remove",
      asImagesHint: "The pages become images. Their text can't be selected or searched anymore, links stop working, and the file can get larger.",
      sumMarked: { one: "1 page gets the watermark.", other: "{n} pages get the watermark." },
      stoppedPdf: "Stopped. Nothing was saved.",
      errorNoText: "Type a text first, such as DRAFT.",
      errorWatermark: "The watermark couldn't be added to {name}. It may be too large for this device.",
      passwordTitle: "Add or remove a password",
      passwordLead: "Lock a PDF with real encryption: AES\u2060-\u2060256, the strongest that PDFs support. Without the password, it doesn't open at all. Your file is safe and never leaves this device.",
      passwordEmpty: "No file yet. Choose a PDF, then type a password for it.",
      passwordGo: "Add password and download",
      unlockGo: "Remove password and download",
      oldPassword: "The password it has now",
      removeOld: "Remove it",
      changeOld: "Change it",
      newPassword: "New password",
      typeAgain: "Type it again",
      showPassword: "Show the password",
      suggestPassword: "Suggest a password",
      passwordHint: "Keep it in a safe place: without it, nobody can open the new PDF, not even you. Send it another way than the file, for example by phone.",
      withPassword: "With the password",
      withoutPassword: "Without it",
      sumNoPassword: "Type a password, and the new PDF will only open with it.",
      sumTypeAgain: "Type the same password once more, to be sure that it's right.",
      sumLocked: "The new PDF will only open with this password.",
      sumWeak: "The new PDF will only open with this password, but it's easy to guess. A longer one is safer.",
      sumOpen: "The new PDF will open without a password.",
      lockChecked: "It was checked again: it only opens with the password.",
      noteNewLock: "The new PDF won't have this file's old password or limits, only the new password.",
      errorNoPassword: "Type a password first.",
      errorNotSame: "The two passwords aren't the same. Type them again, or show the password to check it.",
      compressTitle: "Compress a PDF",
      compressLead: "Make a PDF smaller, for example to send it by email. Your file is safe and never leaves this device.",
      compressEmpty: "No file yet. Choose a PDF, and see how small it gets.",
      compressGo: "Compress and download",
      levelHigh: "Sharp in print",
      levelMedium: "Sharp on a screen",
      levelLow: "The smallest file, but small text in scans can look blurry",
      compressHint: "Only photos and scans lose detail. Text that you can select stays as sharp as it is.",
      compressWorking: "Making the PDF smaller\u2026",
      compressing: "Making image {n} of {total} smaller\u2026",
      sizeBefore: "Before: {size}",
      sizeAfter: "After: {size}",
      lookHint: "A piece of page {page}, enlarged.",
      notSmaller: "not smaller",
      sumPdfSmaller: "The new PDF is {percent}% smaller: {size} instead of {old}.",
      sumNotSmaller: "This PDF can't get any smaller here. Keep the one you have.",
      sumLowerQuality: "With this quality, the PDF doesn't get smaller. Try a lower one.",
      noteMostlyText: "This PDF is mostly text, which doesn't take much space. Only photos and scans can get a lot smaller.",
      noteSmallImages: "The photos and scans in this PDF are small already, so they stay as they are.",
      noteOtherImages: "Some images in this PDF are of a kind that can't be made smaller here, so they stay as they are.",
      noteLargeImages: "Some images are too large for this device, so they stay as they are.",
      noteKeptFiles: "The files attached to this PDF stay in it, as they are.",
      errorCompress: "{name} couldn't be made smaller. It may be too large for this device.",
      imagesTitle: "Images to PDF",
      imagesLead: "Turn JPG and PNG images into one PDF, one image per page. Your images are safe and never leave this device.",
      imagesEmpty: "No images yet. Add JPG or PNG images, and each one becomes a page.",
      imagesStrip: "Pages of the new PDF",
      imagesList: "Images, in order",
      addImages: "Add images",
      imagesGo: "Make PDF and download",
      pageSize: "Page size",
      sizeOfImage: "Same shape as the image",
      rotate: "Rotate {name} to the right",
      rotated: "{name} is rotated.",
      makingPdf: "Making the PDF\u2026",
      noteCut: "This image is damaged. Part of it may be missing.",
      errorNotImage: "{name} wasn't added, because it isn't a JPG or PNG image.",
      errorOtherImage: "{name} wasn't added, because it's a {kind} image. Save it as JPG or PNG first.",
      errorImages: "The PDF couldn't be made. The images may be too large for this device. Try fewer at a time.",
      errorConvert: '{name} wasn\'t added, because it\'s a {kind} image. Save it as JPG first, with "Resize images" above.',
      exportTitle: "PDF to images",
      exportLead: "Turn the pages of a PDF into JPG or PNG images. Your file is safe and never leaves this device.",
      exportEmpty: "No file yet. Choose a PDF, and each page becomes an image.",
      exportPages: "Pages",
      // Word joiners (U+2060) and hard spaces keep the example in one line.
      exportHint: "Leave this empty for all pages, or type some of them, such as 1\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010.",
      sizePrint: "Large, up to 3500 pixels, for printing",
      exportGo: "Make images and download",
      sumImages: { one: "You'll get 1 {kind} image.", other: "You'll get {n} {kind} images in one ZIP file." },
      exportWorking: "Making the images\u2026",
      exporting: "Making image {n} of {total}\u2026",
      stop: "Stop",
      stopped: "Stopped. No images were saved.",
      noteLackingText: "Some Chinese, Japanese or Korean text in this PDF can't be shown here, so it will be missing in the images.",
      errorNoPictures: "{name} wasn't added, because its pages can't be shown here. The file may be damaged, or this browser too old.",
      errorExport: "Page {page} couldn't be turned into an image. It may be too large for this device. Choose a smaller size, or leave this page out.",
      errorExportAll: "The images couldn't be made. They may be too large for this device. Choose a smaller size, or fewer pages.",
      resizeTitle: "Resize images",
      resizeLead: "Make images smaller, or save them as JPG, PNG or WebP. Your images are safe and never leave this device.",
      resizeEmpty: "No images yet. Add one or more, and see how small they get.",
      resizeStrip: "The new images",
      resizeOptions: "What the new images should be like",
      resizeList: "Images before and after",
      resizeGo: "Resize and download",
      imageSize: "Size",
      sameAsNow: "Same as now",
      sizeLarge: "Large, up to 2560 pixels",
      sizeMedium: "Medium, up to 1920 pixels",
      sizeSmall: "Small, up to 1280 pixels",
      sizeOwn: "Another size",
      mostWidth: "Largest width",
      mostHeight: "Largest height",
      ownHint: "In pixels. One is enough. The shape stays the same, and small images aren't made larger.",
      quality: "Quality",
      qualityHigh: "High",
      qualityMedium: "Medium",
      qualityLow: "Low",
      format: "Format",
      imageBefore: "Before: {kind}, {pixels}, {size}",
      imageAfter: "After: {kind}, {pixels}, {size}",
      imageWorking: "After: working\u2026",
      smaller: "{change} ({percent}% smaller)",
      larger: "{change} ({percent}% larger)",
      sumSmaller: {
        one: "The new image is {percent}% smaller: {size} instead of {old}.",
        other: "Together, the new images are {percent}% smaller: {size} instead of {old}.",
      },
      sumLarger: {
        one: "The new image is {percent}% larger: {size} instead of {old}.",
        other: "Together, the new images are {percent}% larger: {size} instead of {old}.",
      },
      sumSame: { one: "The new image isn't smaller: {size}.", other: "Together, the new images aren't smaller: {size}." },
      resizing: "Resizing image {n} of {total}\u2026",
      resizeLimits: "The new images have no hidden details, such as where a photo was taken.",
      resizeDimmed: "Extra brightness for HDR screens is lost.",
      noteMoving: "This image moves. The new one is only its first picture.",
      noteWhite: "The see-through parts become white, because JPG can't have them.",
      noteLong: "Very long images are kept larger, so that text in them can still be read.",
      noteKept: "The picture stays as it was, because a new one wouldn't be a smaller file.",
      noteKeptPng: "The picture stays as it was, because a new PNG wouldn't be a smaller file. Try JPG or WebP.",
      noteGrownPng: "A PNG can become a larger file this way. Try JPG or WebP.",
      imagesCount: { one: "1 image", other: "{n} images" },
      imageReady: "Your image is ready: {size}.",
      errorPixels: "Type a number of pixels, such as 800.",
      errorNotOpened: "{name} wasn't added, because it isn't an image that can be opened here.",
      errorTooLarge: "{name} is too large for this device in this size. Choose a smaller size, or remove it.",
      errorBlocked: "Your browser spoils pictures that web pages make, to protect you from tracking. Allow it for this page, or use another browser.",
      errorResize: "The images couldn't be saved. They may be too large for this device. Try fewer at a time.",
      detailsTitle: "File details",
      detailsLead: "See what a PDF or photo reveals, such as names, dates and places, and remove it. Your files are safe and never leave this device.",
      detailsEmpty: "No files yet. Choose a PDF, or one or more JPG or PNG photos.",
      chooseFiles: "Choose files",
      chooseOtherFiles: "Choose other files",
      detailsClear: "Remove all details",
      detailsUndo: "Undo all changes",
      detailsGo: "Save and download",
      detailsLimits: "What stays as it is: names in the text of the pages, the name of the file, and its dates on your device.",
      noTitle: "No title",
      sumUnchanged: "Nothing is changed yet.",
      sumStays: "The new PDF will still have: {list}.",
      sumNoDetails: "The new PDF will have none of these details.",
      fieldTitle: "Title",
      fieldAuthor: "Author",
      fieldSubject: "Subject",
      fieldKeywords: "Keywords",
      fieldCreator: "Original program",
      fieldProducer: "PDF program",
      fieldCreated: "Date created",
      fieldChanged: "Date changed",
      otherValue: "Another place in the file says {text}.",
      notDate: "The file says {text}, which isn't a proper date.",
      timeZone: "Time zone in the file: {text}",
      restTitle: "Also in this file",
      restHint: "Tick what you want to remove.",
      restNothing: "Nothing else was found: no names on comments, hidden data in photos, attached files or data from programs.",
      restComments: "Names on comments",
      restPhotos: "Hidden data in photos",
      restFiles: "Attached files",
      restExtra: "More entries from programs",
      restPrograms: "Data that programs left on pages",
      restXmp: "A second list of details (XMP)",
      xmpAbout: "The new PDF won't have this list, so that it can't say something else.",
      photoPlace: "Place: {text}",
      photoTime: "Time: {text}",
      photoCamera: "Camera: {text}",
      photoName: "Name: {text}",
      photoOther: "No place, time, camera or name, only other data.",
      showAll: "Show all {n}",
      noteArchive: "This file is marked for archiving (PDF/A). The new PDF won't have that mark.",
      noteAccessible: "This file is marked as accessible (PDF/UA). The new PDF won't have that mark, but works the same.",
      savingDetails: "Saving\u2026",
      detailsGone: "It was checked again: what you removed is no longer in it.",
      errorOneFileDetails: 'The "File details" feature takes one PDF at a time, so only the first file was used.',
      errorDetails: "The PDF couldn't be saved. It may be too large for this device.",
      errorNotClean: "The PDF wasn't saved, because something you removed was still in it.",
      errorNotDetails: "{name} wasn't added, because it isn't a PDF, JPG or PNG.",
      errorMixed: "PDFs and photos can't be open together, so only the photos were used.",
      photosStrip: "The new photos",
      photosList: "Photos and their details",
      photosGo: "Remove details and download",
      photosClear: "Clear the list",
      addPhotos: "Add photos",
      sumPlaces: "Photos that say where they were taken: {n} of {total}.",
      sumPhotos: {
        one: "The new photo won't have the details below. The picture itself stays exactly the same.",
        other: "The new photos won't have the details below. The pictures themselves stay exactly the same.",
      },
      sumPhotosClean: { one: "No hidden details were found in this photo.", other: "No hidden details were found in these photos." },
      photoClean: "No hidden details found.",
      photoMore: "Other data from the camera or a program.",
      photoText: "Text: {text}",
      photoAlso: "Also: {list}",
      photoVideo: "a short video",
      photoCopy: "a small copy of the picture",
      photosLimits: "What stays as it is: what the picture shows, and the name of the file, which can have the date in it.",
      noteWiped: "The place was wiped from this copy. Phones do that when a page opens a photo, so the one on your phone may still have it.",
      noteDimmed: "This photo has extra brightness for HDR screens. The new photo won't have it.",
      photos: { one: "1 photo", other: "{n} photos" },
      photoReady: "Your photo is ready: {size}.",
      photosGone: {
        one: "It was checked again: the details are gone, and the picture is the same.",
        other: "They were checked again: the details are gone, and the pictures are the same.",
      },
      errorPhotos: "The photos couldn't be saved. They may be too large for this device. Try fewer at a time.",
      errorNotCleanPhoto: "{name} wasn't added, because not all of its details could be removed.",
      footer: "No sign-up, no tracking, no ads.",
      offlineReady: "Works without internet too.",
      newVersion: "A new version is ready.",
      reload: "Reload",
      install: "Install as an app",
    },
    ar: {
      appName: "أدوات PDF والصور",
      navLabel: "الأدوات",
      mergeTab: "دمج",
      splitTab: "تقسيم",
      pagesTab: "الصفحات",
      numbersTab: "أرقام الصفحات",
      watermarkTab: "علامة مائية",
      passwordTab: "كلمة المرور",
      compressTab: "ضغط",
      imagesTab: "صور إلى PDF",
      exportTab: "PDF إلى صور",
      resizeTab: "تغيير حجم الصور",
      detailsTab: "تفاصيل الملف",
      mergeTitle: "دمج ملفات PDF",
      mergeLead: "اجمع عدة ملفات PDF في ملف واحد. ملفاتك بأمان ولا تغادر هذا الجهاز.",
      mergeEmpty: "لا توجد ملفات بعد. أضف ملفَّي PDF أو أكثر، ثم رتّبها.",
      mergeDrop: "يمكنك أيضًا سحبها وإفلاتها هنا.",
      stripLabel: "صفحات الملف المدموج",
      filesLabel: "الملفات بالترتيب",
      addPdfs: "إضافة ملفات PDF",
      mergeGo: "دمج وتنزيل",
      removeAll: "إزالة الكل",
      pages: { one: "صفحة واحدة", two: "صفحتان", few: "{n} صفحات", many: "{n} صفحة", other: "{n} صفحة" },
      // The marks (U+2066, U+2069) keep a range left-to-right.
      pageRange: { one: "صفحة {from}", other: "صفحات \u2066{from}\u2013{to}\u2069" },
      sizeKB: "{size}\u00a0ك.ب",
      sizeMB: "{size}\u00a0م.ب",
      fileFacts: "{pages}، {size}",
      opening: "جارٍ الفتح\u2026",
      stripLocked: "مقفل",
      moveUp: "نقل {name} لأعلى",
      moveDown: "نقل {name} لأسفل",
      remove: "إزالة {name}",
      moved: "أصبح {name} في الترتيب {n} من {total}.",
      added: { one: "تمت إضافة ملف واحد.", two: "تمت إضافة ملفين.", few: "تمت إضافة {n} ملفات.", many: "تمت إضافة {n} ملفًا.", other: "تمت إضافة {n} ملف." },
      removed: "تمت إزالة {name}.",
      removedAll: "تمت إزالة جميع الملفات.",
      lockedFile: "هذا الملف محمي بكلمة مرور.",
      password: "كلمة المرور",
      unlock: "فتح القفل",
      wrongPassword: "كلمة المرور غير صحيحة. تحقّق منها وحاول مرة أخرى.",
      unlocked: "{name} مفتوح القفل.",
      noteIncomplete: "هذا الملف تالف. بعض صفحاته مفقودة أو فارغة.",
      noteProtected: "لن تنتقل كلمة مرور هذا الملف أو قيوده إلى الملف الجديد.",
      noteSigned: "هذا الملف موقّع. قد يبقى التوقيع ظاهرًا، لكنه لن يكون معتمدًا في ملف PDF الجديد.",
      noteAttachments: "لن تنتقل الملفات المرفقة بهذا الملف إلى الملف الجديد.",
      errorNotPdf: "لم يُضف {name} لأنه ليس ملف PDF.",
      errorDamaged: "لم يُضف {name} لأنه تالف. حاول الحصول على نسخة جديدة منه.",
      errorUnreadable: "تعذّرت قراءة {name}. ربما نُقل من مكانه، أو كان حجمه أكبر مما يتحمّله هذا الجهاز.",
      errorNoLibrary: "لم يُضف {name} لأن جزءًا من هذه الصفحة لم يكتمل تحميله. تحقّق من اتصالك وحاول مرة أخرى.",
      errorStillLocked: "أدخل كلمة مرور {name}، أو أزله.",
      errorMerge: "تعذّر دمج الملفات. قد يكون حجمها أكبر مما يتحمّله هذا الجهاز. جرّب عددًا أقل من الملفات.",
      needMore: "أضف ملف PDF آخر لتتمكن من الدمج.",
      merging: "جارٍ الدمج\u2026",
      mergingFile: "جارٍ دمج الملف {n} من {total}\u2026",
      mergingEnd: "جارٍ تجهيز الملف\u2026",
      pdfReady: "ملفك جاهز: {pages}، {size}.",
      downloadAgain: "تنزيل مرة أخرى",
      share: "مشاركة",
      splitTitle: "تقسيم ملف PDF",
      // The marks around the examples (U+2066, U+2069) keep them left-to-right.
      splitLead: "احفظ الصفحات التي تحتاجها في ملف PDF جديد. ملفك بأمان ولا يغادر هذا الجهاز.",
      splitEmpty: "لا يوجد ملف بعد. اختر ملف PDF، ثم اكتب الصفحات التي تريد حفظها.",
      splitDrop: "يمكنك أيضًا سحبه وإفلاته هنا.",
      splitStrip: "الصفحات التي ستحتفظ بها",
      splitStripAll: "كل صفحات هذا الملف",
      splitPages: "الصفحات المطلوبة",
      splitHint: "مثال: \u20661-3, 5, 8-10\u2069. ستظهر الصفحات بالترتيب الذي تكتبه.",
      splitHintAll: "اتركه فارغًا لحفظ كل الصفحات، أو اكتب بعضها، مثل \u20661\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010\u2069.",
      splitInto: "حفظ الصفحات في",
      intoOne: "ملف PDF واحد",
      intoRanges: "ملف PDF لكل نطاق",
      intoPages: "ملف PDF لكل صفحة",
      splitGo: "تقسيم وتنزيل",
      choosePdf: "اختيار ملف PDF",
      chooseOther: "اختيار ملف آخر",
      fileOpened: "فُتح {name}: {pages}.",
      sumNothing: "اكتب الصفحات التي تريد الاحتفاظ بها، وستظهر هنا.",
      sumPdf: { one: "سيحتوي الملف الجديد على صفحة واحدة.", two: "سيحتوي الملف الجديد على صفحتين.", few: "سيحتوي الملف الجديد على {n} صفحات.", many: "سيحتوي الملف الجديد على {n} صفحة.", other: "سيحتوي الملف الجديد على {n} صفحة." },
      sumZip: { one: "ستحصل على ملف PDF واحد في ملف ZIP.", two: "ستحصل على ملفَّي PDF في ملف ZIP واحد.", few: "ستحصل على {n} ملفات PDF في ملف ZIP واحد.", many: "ستحصل على {n} ملف PDF في ملف ZIP واحد.", other: "ستحصل على {n} ملف PDF في ملف ZIP واحد." },
      noteRepeated: "الصفحات التي كتبتها مرتين ستظهر فيه مرة واحدة.",
      moreRanges: { one: "نطاق صفحات آخر", two: "نطاقا صفحات آخران", few: "{n} نطاقات صفحات أخرى", many: "{n} نطاقًا آخر من الصفحات", other: "{n} نطاق آخر من الصفحات" },
      errorEmpty: "اكتب أولًا الصفحات التي تريد الاحتفاظ بها، مثل \u20661-3, 5, 8-10\u2069.",
      errorPages: "{text} ليس رقم صفحة ولا نطاقًا. اكتب الصفحات هكذا: \u20661-3, 5, 8-10\u2069.",
      errorNoPage: "لا توجد صفحة رقم {page}. في هذا الملف {pages}.",
      errorBackwards: "النطاق {text} معكوس. اكتب {better} بدلًا منه.",
      errorOneFile: "التقسيم يعمل على ملف واحد في كل مرة، لذلك تم فتح الملف الأول فقط.",
      errorSplit: "تعذّر تقسيم الملف. قد يكون حجمه أكبر مما يتحمّله هذا الجهاز. جرّب عددًا أقل من الصفحات.",
      errorNoZip: "تعذّر إنشاء ملف ZIP لأن جزءًا من هذه الصفحة لم يكتمل تحميله. تحقّق من اتصالك وحاول مرة أخرى.",
      splitting: "جارٍ التقسيم\u2026",
      splittingPdf: "جارٍ إنشاء الملف {n} من {total}\u2026",
      pdfs: { one: "ملف PDF واحد", two: "ملفا PDF", few: "{n} ملفات PDF", many: "{n} ملف PDF", other: "{n} ملف PDF" },
      zipReady: "ملف ZIP جاهز: {pdfs}، {size}.",
      pagesTitle: "تنظيم الصفحات",
      pagesLead: "دوّر صفحات ملف PDF أو احذفها أو انقلها. ملفك بأمان ولا يغادر هذا الجهاز.",
      pagesEmpty: "لا يوجد ملف بعد. اختر ملف PDF لعرض صفحاته.",
      pagesHint: "حدّد الصفحات لتدويرها أو حذفها أو نقلها. يمكنك أيضًا الضغط مطوّلًا على صفحة ثم سحبها.",
      pagesSelected: { one: "تم تحديد صفحة واحدة.", two: "تم تحديد صفحتين.", few: "تم تحديد {n} صفحات.", many: "تم تحديد {n} صفحة.", other: "تم تحديد {n} صفحة." },
      selectAll: "تحديد الكل",
      selectNone: "إلغاء التحديد",
      undo: "تراجع",
      turnLeft: "تدوير إلى اليسار",
      turnRight: "تدوير إلى اليمين",
      deletePages: "حذف",
      moveTo: "نقل إلى",
      moveEarlier: "نقل إلى الموضع السابق",
      moveLater: "نقل إلى الموضع التالي",
      pageNow: "صفحة {n}",
      pageWas: "صفحة {n}، وكانت صفحة {old}",
      pagesTurned: { one: "تم تدوير صفحة واحدة.", two: "تم تدوير صفحتين.", few: "تم تدوير {n} صفحات.", many: "تم تدوير {n} صفحة.", other: "تم تدوير {n} صفحة." },
      pagesDeleted: { one: "تم حذف صفحة واحدة.", two: "تم حذف صفحتين.", few: "تم حذف {n} صفحات.", many: "تم حذف {n} صفحة.", other: "تم حذف {n} صفحة." },
      pagesMoved: {
        one: "أصبحت الصفحة رقم {to} من {total}.", two: "تم نقل صفحتين. أصبحت الأولى رقم {to} من {total}.",
        few: "تم نقل {n} صفحات. أصبحت الأولى رقم {to} من {total}.", many: "تم نقل {n} صفحة. أصبحت الأولى رقم {to} من {total}.",
        other: "تم نقل {n} صفحة. أصبحت الأولى رقم {to} من {total}.",
      },
      undone: "تم التراجع عن آخر تغيير.",
      noteNoPictures: "تعذّر عرض الصفحات هنا، لذلك تظهر أرقامها بدلًا منها.",
      errorAllPages: "لا يمكن حذف كل الصفحات. يجب أن تبقى صفحة واحدة على الأقل.",
      errorNothing: "لم يتغيّر شيء بعد. حدّد صفحة أولًا، ثم دوّرها أو احذفها أو انقلها.",
      errorOnePdf: "تعمل هذه الأداة على ملف PDF واحد في كل مرة، لذلك تم فتح الملف الأول فقط.",
      numbersTitle: "إضافة أرقام الصفحات",
      numbersLead: "أضف رقمًا إلى كل صفحة في ملف PDF، أو إلى بعض الصفحات فقط. ملفك بأمان ولا يغادر هذا الجهاز.",
      numbersEmpty: "لا يوجد ملف بعد. اختر ملف PDF، وشاهد صفحاته مع أرقامها.",
      numbersGo: "إضافة الأرقام وتنزيل الملف",
      numberPlace: "الموقع في الصفحة",
      placeTopLeft: "أعلى اليسار",
      placeTopCenter: "أعلى الوسط",
      placeTopRight: "أعلى اليمين",
      placeBottomLeft: "أسفل اليسار",
      placeBottomCenter: "أسفل الوسط",
      placeBottomRight: "أسفل اليمين",
      numberStyle: "الشكل",
      textSize: "حجم الخط",
      textSmall: "صغير",
      textMedium: "متوسط",
      textLarge: "كبير",
      firstNumber: "أول رقم",
      skipFirst: "عدم ترقيم الصفحة الأولى",
      numbersHint: "اتركه فارغًا لترقيم كل الصفحات، أو اكتب بعضها، مثل \u20661\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010\u2069.",
      sumNumbers: { one: "سيُضاف رقم إلى صفحة واحدة: {from}.", two: "سيُضاف رقم إلى صفحتين، من {from} إلى {to}.", few: "سيُضاف رقم إلى {n} صفحات، من {from} إلى {to}.", many: "سيُضاف رقم إلى {n} صفحة، من {from} إلى {to}.", other: "سيُضاف رقم إلى {n} صفحة، من {from} إلى {to}." },
      sumNoNumbers: "لن يُضاف رقم إلى أي صفحة.",
      numberTaken: "في الصفحة {page} يوجد شيء في هذا الموقع. اختر مكانًا آخر، أو استبعد هذه الصفحة.",
      errorFirst: "اكتب رقمًا صحيحًا، مثل 1.",
      errorNumbers: "تعذّرت إضافة الأرقام إلى {name}. قد يكون حجمه أكبر مما يتحمّله هذا الجهاز.",
      watermarkTitle: "إضافة علامة مائية",
      watermarkLead: "اكتب نصًا على صفحات ملف PDF، مثل الجهة المخصّصة لها النسخة. ملفك بأمان ولا يغادر هذا الجهاز.",
      watermarkEmpty: "لا يوجد ملف بعد. اختر ملف PDF، وشاهد صفحاته مع العلامة المائية.",
      watermarkGo: "إضافة العلامة وتنزيل الملف",
      watermarkText: "النص",
      watermarkWho: "على نسخة من وثيقة هويتك، اكتب الجهة المخصّصة لها، مثل: لطلب الإيجار فقط.",
      readyTexts: "نصوص للاختيار",
      wordCopy: "نسخة",
      wordDraft: "مسودة",
      wordSecret: "سري",
      onEachPage: "في كل صفحة",
      markOnce: "مرة واحدة",
      markRepeated: "مكررة",
      color: "اللون",
      colorGray: "رمادي",
      colorRed: "أحمر",
      colorBlue: "أزرق",
      strength: "درجة الوضوح",
      strengthLight: "خفيفة",
      strengthMedium: "متوسطة",
      strengthStrong: "قوية",
      markedPages: "اتركه فارغًا لاختيار كل الصفحات، أو اكتب بعضها، مثل \u20661\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010\u2069.",
      asImages: "جعل إزالة العلامة أصعب",
      asImagesHint: "تتحوّل الصفحات إلى صور، فلا يمكن تحديد نصها أو البحث فيه، ولا تعمل الروابط فيها، وقد يزيد حجم الملف.",
      sumMarked: { one: "ستُضاف العلامة إلى صفحة واحدة.", two: "ستُضاف العلامة إلى صفحتين.", few: "ستُضاف العلامة إلى {n} صفحات.", many: "ستُضاف العلامة إلى {n} صفحة.", other: "ستُضاف العلامة إلى {n} صفحة." },
      stoppedPdf: "تم الإيقاف. لم يُحفظ شيء.",
      errorNoText: "اكتب نصًا أولًا، مثل مسودة.",
      errorWatermark: "تعذّرت إضافة العلامة إلى {name}. قد يكون حجمه أكبر مما يتحمّله هذا الجهاز.",
      passwordTitle: "إضافة كلمة مرور أو إزالتها",
      passwordLead: "احمِ ملف PDF بتشفير حقيقي: AES\u2060-\u2060256، أقوى تشفير تدعمه ملفات PDF. لا يُفتح الملف إطلاقًا دون كلمة المرور. ملفك بأمان ولا يغادر هذا الجهاز.",
      passwordEmpty: "لا يوجد ملف بعد. اختر ملف PDF، ثم اكتب كلمة مرور له.",
      passwordGo: "إضافة كلمة المرور وتنزيل الملف",
      unlockGo: "إزالة كلمة المرور وتنزيل الملف",
      oldPassword: "كلمة المرور الحالية",
      removeOld: "إزالتها",
      changeOld: "تغييرها",
      newPassword: "كلمة المرور الجديدة",
      typeAgain: "اكتبها مرة أخرى",
      showPassword: "إظهار كلمة المرور",
      suggestPassword: "اقتراح كلمة مرور",
      passwordHint: "احفظها في مكان آمن، فبدونها لا يمكن لأحد فتح الملف الجديد، ولا حتى أنت. وأرسلها بطريقة غير التي ترسل بها الملف، مثل مكالمة هاتفية.",
      withPassword: "بكلمة المرور",
      withoutPassword: "بدونها",
      sumNoPassword: "اكتب كلمة مرور، ولن يُفتح الملف الجديد إلا بها.",
      sumTypeAgain: "اكتب كلمة المرور نفسها مرة أخرى للتأكد من صحتها.",
      sumLocked: "لن يُفتح الملف الجديد إلا بكلمة المرور هذه.",
      sumWeak: "لن يُفتح الملف الجديد إلا بكلمة المرور هذه، لكن تخمينها سهل. اختر كلمة أطول لتكون أكثر أمانًا.",
      sumOpen: "سيُفتح الملف الجديد دون كلمة مرور.",
      lockChecked: "تم التحقق منه مرة أخرى: لا يُفتح إلا بكلمة المرور.",
      noteNewLock: "لن يتضمن ملف PDF الجديد كلمة المرور القديمة لهذا الملف ولا قيوده، وإنما كلمة المرور الجديدة فقط.",
      errorNoPassword: "اكتب كلمة مرور أولًا.",
      errorNotSame: "كلمتا المرور غير متطابقتين. اكتبهما مرة أخرى، أو أظهر كلمة المرور للتحقق منها.",
      compressTitle: "ضغط ملف PDF",
      compressLead: "صغّر حجم ملف PDF، لإرساله بالبريد الإلكتروني مثلًا. ملفك بأمان ولا يغادر هذا الجهاز.",
      compressEmpty: "لا يوجد ملف بعد. اختر ملف PDF، وشاهد كم يصغر حجمه.",
      compressGo: "ضغط وتنزيل",
      levelHigh: "واضحة عند الطباعة",
      levelMedium: "واضحة على الشاشة",
      levelLow: "أصغر حجم، لكن النص الصغير في الصفحات الممسوحة ضوئيًا قد لا يكون واضحًا",
      compressHint: "تقلّ التفاصيل في الصور والصفحات الممسوحة ضوئيًا فقط. يبقى النص الذي يمكنك تحديده واضحًا كما هو.",
      compressWorking: "جارٍ ضغط الملف\u2026",
      compressing: "جارٍ تصغير الصورة {n} من {total}\u2026",
      sizeBefore: "قبل: {size}",
      sizeAfter: "بعد: {size}",
      lookHint: "جزء مكبّر من الصفحة {page}.",
      notSmaller: "ليس أصغر",
      sumPdfSmaller: "الملف الجديد أصغر بنسبة {percent}%: {size} بدلًا من {old}.",
      sumNotSmaller: "لا يمكن تصغير حجم هذا الملف أكثر هنا. احتفظ بملفك كما هو.",
      sumLowerQuality: "لا يصغر حجم الملف بهذه الجودة. جرّب جودة أقل.",
      noteMostlyText: "معظم هذا الملف نصوص، وهي لا تشغل مساحة كبيرة. الصور والصفحات الممسوحة ضوئيًا فقط هي التي يصغر حجمها كثيرًا.",
      noteSmallImages: "حجم الصور والصفحات الممسوحة ضوئيًا في هذا الملف صغير أصلًا، لذلك تبقى كما هي.",
      noteOtherImages: "بعض الصور في هذا الملف من نوع لا يمكن تصغيره هنا، لذلك تبقى كما هي.",
      noteLargeImages: "بعض الصور أكبر مما يتحمّله هذا الجهاز، لذلك تبقى كما هي.",
      noteKeptFiles: "تبقى الملفات المرفقة بهذا الملف فيه كما هي.",
      errorCompress: "تعذّر ضغط {name}. قد يكون حجمه أكبر مما يتحمّله هذا الجهاز.",
      imagesTitle: "تحويل الصور إلى PDF",
      imagesLead: "حوّل صور JPG وPNG إلى ملف PDF واحد، صورة في كل صفحة. تبقى صورك بأمان ولا تغادر هذا الجهاز.",
      imagesEmpty: "لا توجد صور بعد. أضف صور JPG أو PNG، وستصبح كل صورة صفحة.",
      imagesStrip: "صفحات الملف الجديد",
      imagesList: "الصور بالترتيب",
      addImages: "إضافة صور",
      imagesGo: "إنشاء ملف PDF وتنزيله",
      pageSize: "حجم الصفحة",
      sizeOfImage: "حسب أبعاد الصورة",
      rotate: "تدوير {name} إلى اليمين",
      rotated: "تم تدوير {name}.",
      makingPdf: "جارٍ إنشاء الملف\u2026",
      noteCut: "هذه الصورة تالفة. قد يكون جزء منها مفقودًا.",
      errorNotImage: "لم يُضف {name} لأنه ليس صورة JPG أو PNG.",
      errorOtherImage: "لم يُضف {name} لأنه صورة {kind}. احفظه أولًا بصيغة JPG أو PNG.",
      errorImages: "تعذّر إنشاء الملف. قد يكون حجم الصور أكبر مما يتحمّله هذا الجهاز. جرّب عددًا أقل من الصور.",
      errorConvert: 'لم يُضف {name} لأنه صورة {kind}. احفظه أولًا بصيغة JPG من خلال "تغيير حجم الصور" في الأعلى.',
      exportTitle: "تحويل PDF إلى صور",
      exportLead: "حوّل صفحات ملف PDF إلى صور JPG أو PNG. ملفك بأمان ولا يغادر هذا الجهاز.",
      exportEmpty: "لا يوجد ملف بعد. اختر ملف PDF، وستصبح كل صفحة صورة.",
      exportPages: "الصفحات",
      exportHint: "اتركه فارغًا لتحويل كل الصفحات، أو اكتب بعضها، مثل \u20661\u2060-\u20603,\u00a05,\u00a08\u2060-\u206010\u2069.",
      sizePrint: "كبيرة، حتى 3500 بكسل، للطباعة",
      exportGo: "إنشاء الصور وتنزيلها",
      sumImages: {
        one: "ستحصل على صورة {kind} واحدة.", two: "ستحصل على صورتَي {kind} في ملف ZIP واحد.", few: "ستحصل على {n} صور {kind} في ملف ZIP واحد.",
        many: "ستحصل على {n} صورة {kind} في ملف ZIP واحد.", other: "ستحصل على {n} صورة {kind} في ملف ZIP واحد.",
      },
      exportWorking: "جارٍ إنشاء الصور\u2026",
      exporting: "جارٍ إنشاء الصورة {n} من {total}\u2026",
      stop: "إيقاف",
      stopped: "تم الإيقاف. لم تُحفظ أي صور.",
      noteLackingText: "تعذّر هنا عرض بعض النصوص الصينية أو اليابانية أو الكورية في هذا الملف، لذلك لن تظهر في الصور.",
      errorNoPictures: "لم يُضف {name} لأنه تعذّر عرض صفحاته هنا. ربما كان الملف تالفًا، أو المتصفح قديم جدًا.",
      errorExport: "تعذّر تحويل الصفحة {page} إلى صورة. قد تكون أبعادها أكبر مما يتحمّله هذا الجهاز. اختر أبعادًا أصغر، أو استبعد هذه الصفحة.",
      errorExportAll: "تعذّر إنشاء الصور. قد تكون أبعادها أكبر مما يتحمّله هذا الجهاز. اختر أبعادًا أصغر، أو صفحات أقل.",
      resizeTitle: "تغيير حجم الصور",
      resizeLead: "صغّر حجم الصور، أو احفظها بصيغة JPG أو PNG أو WebP. تبقى صورك بأمان ولا تغادر هذا الجهاز.",
      resizeEmpty: "لا توجد صور بعد. أضف صورة واحدة أو أكثر، وشاهد كم يصغر حجمها.",
      resizeStrip: "الصور الجديدة",
      resizeOptions: "خيارات الصور الجديدة",
      resizeList: "الصور قبل التغيير وبعده",
      resizeGo: "تغيير الحجم ثم التنزيل",
      imageSize: "الأبعاد",
      sameAsNow: "كما هي الآن",
      sizeLarge: "كبيرة، حتى 2560 بكسل",
      sizeMedium: "متوسطة، حتى 1920 بكسل",
      sizeSmall: "صغيرة، حتى 1280 بكسل",
      sizeOwn: "أبعاد أخرى",
      mostWidth: "أقصى عرض",
      mostHeight: "أقصى ارتفاع",
      ownHint: "بالبكسل، ويكفي أحدهما. يبقى شكل الصورة كما هو، ولا تُكبَّر الصور الصغيرة.",
      quality: "الجودة",
      qualityHigh: "عالية",
      qualityMedium: "متوسطة",
      qualityLow: "منخفضة",
      format: "الصيغة",
      // The marks in {pixels} keep the width before the height.
      imageBefore: "قبل: {kind}، {pixels}، {size}",
      imageAfter: "بعد: {kind}، {pixels}، {size}",
      imageWorking: "بعد: جارٍ العمل\u2026",
      smaller: "{change} (أصغر بنسبة {percent}%)",
      larger: "{change} (أكبر بنسبة {percent}%)",
      sumSmaller: {
        one: "الصورة الجديدة أصغر بنسبة {percent}%: {size} بدلًا من {old}.",
        two: "الصورتان الجديدتان معًا أصغر بنسبة {percent}%: {size} بدلًا من {old}.",
        other: "الصور الجديدة معًا أصغر بنسبة {percent}%: {size} بدلًا من {old}.",
      },
      sumLarger: {
        one: "الصورة الجديدة أكبر بنسبة {percent}%: {size} بدلًا من {old}.",
        two: "الصورتان الجديدتان معًا أكبر بنسبة {percent}%: {size} بدلًا من {old}.",
        other: "الصور الجديدة معًا أكبر بنسبة {percent}%: {size} بدلًا من {old}.",
      },
      sumSame: { one: "لم يصغر حجم الصورة الجديدة: {size}.", two: "لم يصغر حجم الصورتين الجديدتين معًا: {size}.", other: "لم يصغر حجم الصور الجديدة معًا: {size}." },
      resizing: "جارٍ تغيير حجم الصورة {n} من {total}\u2026",
      resizeLimits: "لا تحتوي الصور الجديدة على تفاصيل مخفية، مثل مكان التقاط الصورة.",
      resizeDimmed: "لن ينتقل السطوع الإضافي لشاشات HDR.",
      noteMoving: "هذه الصورة متحركة. الصورة الجديدة هي اللقطة الأولى منها فقط.",
      noteWhite: "ستصبح الأجزاء الشفافة بيضاء، لأن صيغة JPG لا تدعم الشفافية.",
      noteLong: "تبقى الصور الطويلة جدًا أكبر، حتى يظل النص فيها مقروءًا.",
      noteKept: "بقيت الصورة كما هي، لأن حجم الملف الجديد لن يكون أصغر.",
      noteKeptPng: "بقيت الصورة كما هي، لأن حجم ملف PNG الجديد لن يكون أصغر. جرّب صيغة JPG أو WebP.",
      noteGrownPng: "قد يصبح حجم ملف PNG أكبر بهذه الطريقة. جرّب صيغة JPG أو WebP.",
      imagesCount: { one: "صورة واحدة", two: "صورتان", few: "{n} صور", many: "{n} صورة", other: "{n} صورة" },
      imageReady: "صورتك جاهزة: {size}.",
      errorPixels: "اكتب عددًا من البكسلات، مثل 800.",
      errorNotOpened: "لم يُضف {name} لأنه ليس صورة يمكن فتحها هنا.",
      errorTooLarge: "أبعاد {name} أكبر مما يتحمّله هذا الجهاز. اختر أبعادًا أصغر، أو أزله.",
      errorBlocked: "متصفحك يُفسد الصور التي تنشئها صفحات الويب لحمايتك من التتبّع. اسمح بذلك لهذه الصفحة، أو استخدم متصفحًا آخر.",
      errorResize: "تعذّر حفظ الصور. قد يكون حجمها أكبر مما يتحمّله هذا الجهاز. جرّب عددًا أقل من الصور.",
      detailsTitle: "تفاصيل الملف",
      detailsLead: "اعرف ما يكشفه ملف PDF أو الصورة، مثل الأسماء والتواريخ والأماكن، ثم أزله. ملفاتك بأمان ولا تغادر هذا الجهاز.",
      detailsEmpty: "لا توجد ملفات بعد. اختر ملف PDF، أو صورة واحدة أو أكثر بصيغة JPG أو PNG.",
      chooseFiles: "اختيار ملفات",
      chooseOtherFiles: "اختيار ملفات أخرى",
      detailsClear: "إزالة جميع التفاصيل",
      detailsUndo: "التراجع عن جميع التغييرات",
      detailsGo: "حفظ وتنزيل",
      detailsLimits: "ما يبقى كما هو: الأسماء داخل نص الصفحات، واسم الملف، وتواريخه على جهازك.",
      noTitle: "بلا عنوان",
      sumUnchanged: "لم يتغيّر شيء بعد.",
      sumStays: "سيبقى في الملف الجديد: {list}.",
      sumNoDetails: "لن يحتوي الملف الجديد على أي من هذه التفاصيل.",
      fieldTitle: "العنوان",
      fieldAuthor: "المؤلف",
      fieldSubject: "الموضوع",
      fieldKeywords: "الكلمات المفتاحية",
      fieldCreator: "البرنامج الأصلي",
      fieldProducer: "برنامج PDF",
      fieldCreated: "تاريخ الإنشاء",
      fieldChanged: "تاريخ التعديل",
      otherValue: "مكتوب في مكان آخر من الملف: {text}.",
      notDate: "المكتوب في الملف هو {text}، وهذا ليس تاريخًا صحيحًا.",
      timeZone: "المنطقة الزمنية في الملف: {text}",
      restTitle: "يوجد أيضًا في هذا الملف",
      restHint: "حدّد ما تريد إزالته.",
      restNothing: "لم يُعثر على شيء آخر: لا أسماء على التعليقات، ولا بيانات مخفية في الصور، ولا ملفات مرفقة، ولا بيانات من البرامج.",
      restComments: "الأسماء على التعليقات",
      restPhotos: "البيانات المخفية في الصور",
      restFiles: "الملفات المرفقة",
      restExtra: "معلومات أخرى من البرامج",
      restPrograms: "بيانات تركتها البرامج في الصفحات",
      restXmp: "قائمة تفاصيل ثانية (XMP)",
      xmpAbout: "لن تنتقل هذه القائمة إلى الملف الجديد، حتى لا تذكر شيئًا مختلفًا.",
      photoPlace: "المكان: {text}",
      photoTime: "الوقت: {text}",
      photoCamera: "الكاميرا: {text}",
      photoName: "الاسم: {text}",
      photoOther: "لا يوجد مكان أو وقت أو كاميرا أو اسم، بل بيانات أخرى فقط.",
      showAll: "عرض الكل ({n})",
      noteArchive: "هذا الملف مخصّص للأرشفة (PDF/A). لن تنتقل علامة الأرشفة إلى الملف الجديد.",
      noteAccessible: "هذا الملف يحمل علامة سهولة الوصول (PDF/UA). لن تنتقل العلامة إلى الملف الجديد، لكنه سيعمل بالطريقة نفسها.",
      savingDetails: "جارٍ الحفظ\u2026",
      detailsGone: "تم التحقّق منه مرة أخرى: ما أزلته لم يعد موجودًا فيه.",
      errorOneFileDetails: 'خاصية "تفاصيل الملف" تعمل على ملف واحد في كل مرة، لذلك تم فتح الملف الأول فقط.',
      errorDetails: "تعذّر حفظ الملف. قد يكون حجمه أكبر مما يتحمّله هذا الجهاز.",
      errorNotClean: "لم يُحفظ الملف لأن شيئًا مما أزلته ما زال موجودًا فيه.",
      errorNotDetails: "لم يُضف {name} لأنه ليس ملف PDF ولا صورة JPG أو PNG.",
      errorMixed: "لا يمكن فتح ملفات PDF والصور معًا، لذلك تم فتح الصور فقط.",
      photosStrip: "الصور الجديدة",
      photosList: "الصور وتفاصيلها",
      photosGo: "إزالة التفاصيل ثم التنزيل",
      photosClear: "إفراغ القائمة",
      addPhotos: "إضافة صور",
      sumPlaces: "الصور التي تذكر مكان التقاطها: {n} من {total}.",
      sumPhotos: {
        one: "لن تحتوي الصورة الجديدة على التفاصيل أدناه. تبقى الصورة نفسها كما هي تمامًا.",
        two: "لن تحتوي الصورتان الجديدتان على التفاصيل أدناه. تبقى الصورتان نفسهما كما هما تمامًا.",
        other: "لن تحتوي الصور الجديدة على التفاصيل أدناه. تبقى الصور نفسها كما هي تمامًا.",
      },
      sumPhotosClean: { one: "لم يُعثر على تفاصيل مخفية في هذه الصورة.", two: "لم يُعثر على تفاصيل مخفية في هاتين الصورتين.", other: "لم يُعثر على تفاصيل مخفية في هذه الصور." },
      photoClean: "لم يُعثر على تفاصيل مخفية.",
      photoMore: "بيانات أخرى من الكاميرا أو من أحد البرامج.",
      photoText: "النص: {text}",
      photoAlso: "يوجد أيضًا: {list}",
      photoVideo: "فيديو قصير",
      photoCopy: "نسخة صغيرة من الصورة",
      photosLimits: "ما يبقى كما هو: ما يظهر في الصورة، واسم الملف الذي قد يتضمّن التاريخ.",
      noteWiped: "المكان ممسوح من هذه النسخة. تفعل الهواتف ذلك عندما تفتح صفحة ويب صورة، لذلك قد يكون المكان ما زال موجودًا في الصورة التي على هاتفك.",
      noteDimmed: "تحتوي هذه الصورة على سطوع إضافي لشاشات HDR. لن ينتقل إلى الصورة الجديدة.",
      photos: { one: "صورة واحدة", two: "صورتان", few: "{n} صور", many: "{n} صورة", other: "{n} صورة" },
      photoReady: "صورتك جاهزة: {size}.",
      photosGone: {
        one: "تم التحقّق منها مرة أخرى: أُزيلت التفاصيل، ولم تتغيّر الصورة.",
        two: "تم التحقّق منهما مرة أخرى: أُزيلت التفاصيل، ولم تتغيّر الصورتان.",
        other: "تم التحقّق منها مرة أخرى: أُزيلت التفاصيل، ولم تتغيّر الصور.",
      },
      errorPhotos: "تعذّر حفظ الصور. قد يكون حجمها أكبر مما يتحمّله هذا الجهاز. جرّب عددًا أقل من الصور.",
      errorNotCleanPhoto: "لم يُضف {name} لأنه تعذّرت إزالة جميع تفاصيله.",
      footer: "بلا تسجيل، ولا تتبّع، ولا إعلانات.",
      offlineReady: "تعمل أيضًا دون إنترنت.",
      newVersion: "يتوفر إصدار جديد.",
      reload: "إعادة التحميل",
      install: "تثبيت التطبيق",
    },
  };

  // ---------------------------------------------------------------------------
  // 2. Language
  // ---------------------------------------------------------------------------

  // All the sites on haythamkhalil.dev share one storage, hence the prefix.
  const LANG_KEY = "pdf-image-toolbox-lang";
  let lang = "en";

  // The saved choice wins, then the first browser language we have, then English.
  function pickLang(saved, browserLangs) {
    if (Object.hasOwn(TEXT, saved || "")) return saved;
    for (const full of browserLangs || []) {
      const short = full.toLowerCase().split("-")[0];
      if (Object.hasOwn(TEXT, short)) return short;
    }
    return "en";
  }

  // Storage can be blocked. The app must still work, it just won't remember.
  function readSavedLang() {
    try { return localStorage.getItem(LANG_KEY); } catch (e) { return null; }
  }
  function saveLang(value) {
    try { localStorage.setItem(LANG_KEY, value); } catch (e) { /* not remembered */ }
  }

  // Gives a text in the current language, with the {values} filled in. For texts with plural
  // forms, values.n picks the form.
  function say(key, values) {
    let text = TEXT[lang][key];
    if (typeof text !== "string") {
      text = text[new Intl.PluralRules(lang).select(values.n)] || text.other;
    }
    return text.replace(/\{(\w+)\}/g, function (all, name) {
      // The marks keep a file name, or what the user typed, in one piece inside a sentence of
      // the other direction.
      return ["name", "text", "better"].includes(name) ? "\u2068" + values[name] + "\u2069" : values[name];
    });
  }

  // Tools add a function here to redraw their own text after a language change.
  const onLang = [];

  function showLang(next) {
    lang = next;
    const text = TEXT[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    for (const el of document.querySelectorAll("[data-i18n]")) {
      el.textContent = text[el.dataset.i18n];
    }
    for (const el of document.querySelectorAll("[data-i18n-label]")) {
      el.setAttribute("aria-label", text[el.dataset.i18nLabel]);
    }
    // The button names the other language, in that language.
    const button = document.getElementById("lang-switch");
    button.lang = lang === "ar" ? "en" : "ar";
    button.textContent = lang === "ar" ? "English" : "العربية";
    showTitle();
    showLink();
    for (const redraw of onLang) redraw();
  }

  // ---------------------------------------------------------------------------
  // 3. Tools
  // ---------------------------------------------------------------------------

  const TOOLS = ["merge", "split", "pages", "numbers", "watermark", "password", "compress", "images", "export", "resize", "details"];
  let tool = "merge";

  // "#split" gives "split". Anything unknown gives the first tool.
  function toolFromHash(hash) {
    const name = hash.replace(/^#/, "");
    return TOOLS.includes(name) ? name : TOOLS[0];
  }

  function showTool(next) {
    tool = next;
    for (const section of document.querySelectorAll("[data-tool]")) {
      section.hidden = section.dataset.tool !== tool;
    }
    for (const link of document.querySelectorAll(".tabs a")) {
      if (link.hash === "#" + tool) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    showTitle();
    showLink();
  }

  // On phones, the line of links is wider than the screen. Brings the chosen one to its middle, without
  // scrolling the page.
  function showLink() {
    const tabs = document.querySelector(".tabs"), link = tabs.querySelector("[aria-current]");
    if (!link) return;
    const middle = function (el) { const box = el.getBoundingClientRect(); return box.left + box.width / 2; };
    tabs.scrollBy(middle(link) - middle(tabs), 0);
    showMore();
  }

  // Says at which ends of the line there are more links, and style.css lets them fade out there.
  function showMore() {
    const tabs = document.querySelector(".tabs");
    const hidden = tabs.scrollWidth - tabs.clientWidth, passed = Math.abs(tabs.scrollLeft); // below 0 in Arabic
    tabs.classList.toggle("more-before", passed > 4);
    tabs.classList.toggle("more-after", passed < hidden - 4);
  }

  function showTitle() {
    const text = TEXT[lang];
    document.title = text[tool + "Title"] + " | " + text.appName;
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  function start() {
    showTool(toolFromHash(location.hash));
    showLang(pickLang(readSavedLang(), navigator.languages));

    document.getElementById("lang-switch").addEventListener("click", function () {
      showLang(lang === "ar" ? "en" : "ar");
      saveLang(lang);
    });

    document.querySelector(".tabs").addEventListener("scroll", showMore, { passive: true });
    // Only for another width: on phones, the address bar changes the height all the time.
    let width = window.innerWidth;
    window.addEventListener("resize", function () {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      showLink();
    });
    // The links are a bit wider in their own font. The Arabic one may only load after a change of the language.
    if (document.fonts) document.fonts.addEventListener("loadingdone", showLink);

    window.addEventListener("hashchange", function () {
      showTool(toolFromHash(location.hash));
      // Take keyboard and screen reader users to the tool they opened.
      document.querySelector('[data-tool="' + tool + '"] h1').focus();
    });

    // A file dropped beside a tool would replace the page, and lose the user's work.
    for (const type of ["dragover", "drop"]) {
      window.addEventListener(type, function (event) { event.preventDefault(); });
    }
  }

  // For the tools and tests.js. tests.html has no language switch, so nothing starts there.
  window.Toolbox = { TEXT, TOOLS, LANG_KEY, pickLang, toolFromHash, say, onLang };
  if (document.getElementById("lang-switch")) start();
})();
