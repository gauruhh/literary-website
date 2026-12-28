import AccountLayout from "../account/layout";

/**
 * Pages for readers with an account that are not the account itself: Contact, and the way to the
 * author's pages elsewhere. The account's own frame (../account/layout): drawn for every request,
 * a strict policy, never cached or indexed.
 */
export const instant = false;
export { generateMetadata, generateStaticParams, viewport } from "../account/layout";
export default AccountLayout;
