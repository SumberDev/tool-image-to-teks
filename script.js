// State variables
let images = [];
let recognizedTexts = [];
let currentProcessingIndex = 0;
let scheduler = null;

// DOM Elements
const imageInput = document.getElementById("imageInput");
const previewContainer = document.getElementById("previewContainer");
const generateBtn = document.getElementById("generateBtn");
const resultText = document.getElementById("resultText");
const formattedResult = document.getElementById("formattedResult");
const copyBtn = document.getElementById("copyBtn");
const downloadPdfBtn = document.getElementById("downloadPdfBtn");
const downloadWordBtn = document.getElementById("downloadWordBtn");
const loading = document.querySelector(".loading");
const clearBtn = document.getElementById("clearBtn");
const progress = document.querySelector(".progress");
const progressText = document.querySelector(".progress-text");
const modeBtns = document.querySelectorAll(".mode-btn");

// Initialize Tesseract
const initTesseract = async () => {
  try {
    const scheduler = Tesseract.createScheduler();
    const worker = await Tesseract.createWorker();
    await worker.loadLanguage('eng+ind');
    await worker.initialize('eng+ind');
    scheduler.addWorker(worker);
    return scheduler;
  } catch (error) {
    console.error('Error initializing Tesseract:', error);
    throw error;
  }
};

// Create image preview
const createImagePreview = (file, index) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = document.createElement("img");
      img.src = e.target.result;
      img.classList.add("preview-img");
      img.dataset.index = index;
      
      const container = document.createElement("div");
      container.className = "preview-container";
      container.dataset.index = index;
      
      const orderLabel = document.createElement("div");
      orderLabel.className = "order-label";
      orderLabel.textContent = `#${index + 1}`;
      
      container.appendChild(orderLabel);
      container.appendChild(img);
      
      resolve({
        container,
        data: {
          data: e.target.result,
          name: file.name,
          originalIndex: index
        }
      });
    };
    reader.readAsDataURL(file);
  });
};

// Handle image upload
imageInput.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files).filter(file => file.type.startsWith('image/'));
  
  if (files.length === 0) {
    alert("Please select valid image files!");
    return;
  }
  
  if (images.length + files.length > 500) {
    alert("Maximum 500 images can be processed at once!");
    return;
  }
  
  const loadingPreview = document.createElement("div");
  loadingPreview.className = "preview-loading";
  loadingPreview.textContent = "Preparing previews...";
  previewContainer.appendChild(loadingPreview);
  
  try {
    const startIndex = images.length;
    const previewPromises = files.map((file, index) => 
      createImagePreview(file, startIndex + index)
    );
    const previews = await Promise.all(previewPromises);
    
    if (previewContainer.contains(loadingPreview)) {
      previewContainer.removeChild(loadingPreview);
    }
    
    previews.forEach(({container, data}) => {
      previewContainer.appendChild(container);
      images.push(data);
    });
    
    let totalLabel = previewContainer.querySelector('.total-images');
    if (totalLabel) {
      totalLabel.textContent = `Total Images: ${images.length}`;
    } else {
      totalLabel = document.createElement("div");
      totalLabel.className = "total-images";
      totalLabel.textContent = `Total Images: ${images.length}`;
      previewContainer.insertBefore(totalLabel, previewContainer.firstChild);
    }
    
    imageInput.value = '';
    
  } catch (error) {
    console.error("Error preparing previews:", error);
    alert("Error preparing image previews. Please try again.");
    if (previewContainer.contains(loadingPreview)) {
      previewContainer.removeChild(loadingPreview);
    }
  }
});

// Generate text from images
generateBtn.addEventListener("click", async () => {
  if (images.length === 0) {
    alert("Please upload images first!");
    return;
  }

  loading.style.display = "block";
  resultText.value = "";
  formattedResult.innerHTML = "";
  recognizedTexts = new Array(images.length);
  currentProcessingIndex = 0;
  
  try {
    if (!scheduler) {
      scheduler = await initTesseract();
    }

    const batchSize = 3; // Reduced batch size for mobile
    const totalBatches = Math.ceil(images.length / batchSize);
    
    for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
      const start = batchIndex * batchSize;
      const end = Math.min(start + batchSize, images.length);
      const currentBatch = images.slice(start, end);
      
      const batchPromises = currentBatch.map(async (image, index) => {
        const actualIndex = start + index;
        try {
          const result = await scheduler.addJob('recognize', image.data);

          recognizedTexts[actualIndex] = {
            name: image.name,
            text: result.data.text,
            confidence: result.data.confidence,
            originalIndex: image.originalIndex
          };
          
          currentProcessingIndex++;
          updateProgress((currentProcessingIndex / images.length) * 100);
          
        } catch (err) {
          console.error(`Error processing ${image.name}:`, err);
          recognizedTexts[actualIndex] = {
            name: image.name,
            text: `Error processing image: ${err.message}`,
            confidence: 0,
            originalIndex: image.originalIndex
          };
        }
      });
      
      await Promise.all(batchPromises);
    }
    
    recognizedTexts = recognizedTexts
      .filter(Boolean)
      .sort((a, b) => a.originalIndex - b.originalIndex);
    
    displayResults();
    
  } catch (error) {
    console.error("Error processing images:", error);
    alert("Error processing images. Please try again.");
  } finally {
    loading.style.display = "none";
  }
});

// Update progress
const updateProgress = (percentage) => {
  progress.style.width = `${percentage}%`;
  progressText.textContent = `${Math.round(percentage)}% Complete`;
};

// Display results
const displayResults = () => {
  let plainText = "";
  let formattedHtml = "";

  recognizedTexts.forEach((data, index) => {
    plainText += `[${data.name}]\n${data.text}\n${index < recognizedTexts.length - 1 ? "\n---\n\n" : ""}`;
    formattedHtml += `<div>`;
    formattedHtml += `<h4>${data.name}</h4>`;
    formattedHtml += `<p>${data.text}</p>`;
    formattedHtml += `</div>`;
    
    if (index < recognizedTexts.length - 1) {
      formattedHtml += '<hr>';
    }
  });

  resultText.value = plainText || "No text was recognized.";
  formattedResult.innerHTML = formattedHtml || "<p>No text was recognized.</p>";
};

// Toggle view mode
modeBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    modeBtns.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    
    const mode = btn.dataset.mode;
    if (mode === "plain") {
      resultText.style.display = "block";
      formattedResult.style.display = "none";
    } else {
      resultText.style.display = "none";
      formattedResult.style.display = "block";
    }
  });
});

// Copy text
copyBtn.addEventListener("click", () => {
  const textToCopy = formattedResult.style.display === "none" 
    ? resultText.value 
    : formattedResult.innerText;
    
  navigator.clipboard.writeText(textToCopy)
    .then(() => alert("Text copied to clipboard!"))
    .catch(err => {
      console.error("Error copying text:", err);
      alert("Error copying text. Please try again.");
    });
});

// Download as PDF
downloadPdfBtn.addEventListener("click", () => {
  if (!recognizedTexts.length) {
    alert("Please generate text first!");
    return;
  }

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    recognizedTexts.forEach((data, index) => {
      if (index > 0) {
        doc.addPage();
      }
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(data.name, 15, 15);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(12);
      
      const content = data.text;
      const splitText = doc.splitTextToSize(content, 180);
      let yPosition = 25;
      
      splitText.forEach(line => {
        if (yPosition > 280) {
          doc.addPage();
          yPosition = 15;
        }
        doc.text(line, 15, yPosition);
        yPosition += 7;
      });
    });

    doc.save("extracted-text.pdf");
  } catch (error) {
    console.error("Error generating PDF:", error);
    alert("Error generating PDF. Please try again.");
  }
});

// Download as Word
downloadWordBtn.addEventListener("click", async () => {
  if (!recognizedTexts.length) {
    alert("Please generate text first!");
    return;
  }

  try {
    const { Document, Paragraph, TextRun } = window.docx;
    
    const children = [];
    
    recognizedTexts.forEach((data, index) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: data.name,
              bold: true,
              size: 32,
            })
          ]
        })
      );
      
      children.push(new Paragraph({}));
      
      const paragraphs = data.text.split('\n').filter(p => p.trim());
      paragraphs.forEach(para => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: para,
                size: 24
              })
            ]
          })
        );
      });
      
      if (index < recognizedTexts.length - 1) {
        children.push(new Paragraph({}));
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: "----------------------------------------",
                size: 24
              })
            ]
          })
        );
        children.push(new Paragraph({}));
      }
    });
    
    const doc = new Document({
      sections: [{
        properties: {},
        children: children
      }]
    });

    const blob = await window.docx.Packer.toBlob(doc);
    window.saveAs(blob, "extracted-text.docx");
    
  } catch (error) {
    console.error("Error generating Word document:", error);
    alert("Error generating Word document. Please try again.");
  }
});

// Clear all
clearBtn.addEventListener("click", () => {
  images = [];
  recognizedTexts = [];
  previewContainer.innerHTML = "";
  resultText.value = "";
  formattedResult.innerHTML = "";
  updateProgress(0);
});

// Cleanup worker when page unloads
window.addEventListener('beforeunload', async () => {
  if (scheduler) {
    await scheduler.terminate();
  }
});

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  modeBtns[0].click(); // Activate plain text mode by default
});