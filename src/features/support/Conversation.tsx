import type { SupportRequest } from "./shape";
import { commentLang } from "@/features/comments/text";

/** The messages of a request, oldest first, with their pictures. For both sides of it. */
export function Conversation({
  request,
  names,
  picture,
  date,
}: {
  request: SupportRequest;
  names: { author: string; reader: string };
  /** The word for a picture; they are numbered. */
  picture: string;
  date: (iso: string) => string;
}) {
  let number = 0;
  return (
    <ol className="conversation" data-testid="conversation">
      {request.messages.map((message) => (
        <li key={message.id} data-author={message.author ? "" : undefined}>
          <p className="conversation-by">
            <strong>{message.author ? names.author : names.reader}</strong>{" "}
            <time dateTime={message.at}>{date(message.at)}</time>
          </p>
          <p className="written" lang={commentLang(message.body)}>
            {message.body}
          </p>
          {message.files.length > 0 ? (
            <ul className="conversation-pictures">
              {message.files.map((file) => (
                <li key={file.id}>
                  <a href={`/api/support-picture/${file.id}`} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private, never through the image service */}
                    <img
                      src={`/api/support-picture/${file.id}`}
                      width={file.width}
                      height={file.height}
                      alt={`${picture} ${++number}`}
                      loading="lazy"
                    />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
