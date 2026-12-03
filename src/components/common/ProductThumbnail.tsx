import React, { useState } from 'react';

interface ProductThumbnailProps {
  image?: string;
  icon?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  iconClassName?: string;
}

/**
 * Renders a product image when available, automatically falling back to its icon
 * if no image is configured or if loading fails.
 */
export const ProductThumbnail: React.FC<ProductThumbnailProps> = ({
  image,
  icon = '🛒',
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  iconClassName = '',
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(image) && failedSrc !== image;

  if (showImage && image) {
    return (
      <div className={`overflow-hidden flex items-center justify-center ${className}`}>
        <img
          src={image}
          alt={alt}
          loading="lazy"
          onError={() => setFailedSrc(image)}
          className={imgClassName}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center ${className}`}>
      <span className={iconClassName}>{icon || '🛒'}</span>
    </div>
  );
};
