import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";

interface StudioGuideProps {
  open: boolean;
  onClose: () => void;
}

export default function StudioGuide({ open, onClose }: StudioGuideProps) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-[100]">
      <div className="studio-dialog-backdrop" aria-hidden="true" />
      <div className="studio-dialog-layout">
        <DialogPanel className="studio-dialog">
          <header>
            <DialogTitle>How to use the editor</DialogTitle>
            <button type="button" className="studio-button studio-button-secondary" onClick={onClose}>Close</button>
          </header>
          <div className="studio-dialog-content studio-guide-content">
            <ol>
              <li>Choose a storefront page from the <strong>Page</strong> menu.</li>
              <li>Choose a section from <strong>Components</strong> or turn on <strong>Inspect</strong> and pick an element in the preview. Edit the selection under <strong>Content</strong>. Press Escape to return to browsing the preview.</li>
              <li>Use <strong>Review draft</strong> to save or publish design edits. Settings that update the store directly explain when they go live.</li>
            </ol>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
