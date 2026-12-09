// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Minimal soulbound token interface (ERC-5192).
interface IERC5192 {
    event Locked(uint256 tokenId);
    event Unlocked(uint256 tokenId);

    function locked(uint256 tokenId) external view returns (bool);
}

/// @title CertChain
/// @notice Verifiable, non-transferable (soulbound) certificates issued on-chain
///         by approved institutions. Anyone can verify a certificate by its ID.
contract CertChain is ERC721, AccessControl, IERC5192 {
    // ───────────────────────── Roles & limits ─────────────────────────
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    uint256 public constant MAX_BATCH = 100;

    // ───────────────────────── Types ─────────────────────────
    enum Status {
        NotFound,
        Valid,
        Revoked,
        Expired
    }

    struct Issuer {
        string name;
        string website;
    }

   struct Certificate {
        address recipient;
        address issuer;
        string recipientName;
        string title; // course, programme or award name
        string metadataURI; // optional: IPFS link to a PDF or JSON metadata
        uint64 issuedAt;
        uint64 expiresAt; // 0 = never expires
        bool revoked;
        string revokeReason;
    }

// ───────────────────────── Events ─────────────────────────
    event IssuerAdded(address indexed issuer, string name);
    event IssuerRemoved(address indexed issuer);
    event CertificateIssued(
        uint256 indexed tokenId,
        address indexed issuer,
        address indexed recipient,
        string title
    );
    event CertificateRevoked(uint256 indexed tokenId, address indexed revokedBy, string reason);


    // ───────────────────────── Errors ─────────────────────────
    error Soulbound();
    error InvalidAddress();
    error EmptyField();
    error InvalidExpiry();
    error BatchTooLarge();
    error LengthMismatch();
    error NonexistentCertificate(uint256 tokenId);
    error NotAuthorizedToRevoke();
    error AlreadyRevoked();
 

 // ───────────────────────── Storage ─────────────────────────
    uint256 private _nextId = 1;
    mapping(uint256 => Certificate) private _certs;
    mapping(address => Issuer) private _issuers;
    mapping(address => uint256[]) private _byRecipient;
    mapping(address => uint256[]) private _byIssuer;

    
    constructor(address admin) ERC721("CertChain Certificate", "CERT") {
      if (admin == address(0)) revert InvalidAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }


       // ───────────────────────── Admin: issuers ─────────────────────────

    /// @notice Approve an institution to issue certificates.
    function addIssuer(address account, string calldata name, string calldata website)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (account == address(0)) revert InvalidAddress();
        if (bytes(name).length == 0) revert EmptyField();
        _issuers[account] = Issuer(name, website);
        _grantRole(ISSUER_ROLE, account);
        emit IssuerAdded(account, name);
    }

    /// @notice Stop an institution from issuing new certificates.
    /// @dev Certificates it already issued stay valid unless revoked individually.
    function removeIssuer(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _revokeRole(ISSUER_ROLE, account);
        emit IssuerRemoved(account);
    }

// ───────────────────────── Views ─────────────────────────

    /// @notice One-call verification for the public verify page.
    /// @dev Returns Status.NotFound (and an empty struct) instead of reverting for unknown IDs.
    function verify(uint256 tokenId)
        external
        view
        returns (Status status, Certificate memory cert, string memory issuerName)
    {
        cert = _certs[tokenId];
        status = _status(cert);
        issuerName = _issuers[cert.issuer].name;
    }

    function statusOf(uint256 tokenId) external view returns (Status) {
        return _status(_certs[tokenId]);
    }

    function getCertificate(uint256 tokenId) external view returns (Certificate memory) {
        return _getExisting(tokenId);
    }

    function certificatesOf(address recipient) external view returns (uint256[] memory) {
        return _byRecipient[recipient];
    }

    function certificatesIssuedBy(address issuer) external view returns (uint256[] memory) {
        return _byIssuer[issuer];
    }

    function issuerInfo(address account)
        external
        view
        returns (string memory name, string memory website, bool active)
    {
        Issuer storage i = _issuers[account];
        return (i.name, i.website, hasRole(ISSUER_ROLE, account));
    }

    function totalIssued() external view returns (uint256) {
        return _nextId - 1;
    }

    /// @inheritdoc IERC5192
    function locked(uint256 tokenId) external view returns (bool) {
        _requireOwned(tokenId);
        return true;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return _certs[tokenId].metadataURI;
    }

 // ───────────────────────── Soulbound enforcement ─────────────────────────

    /// @dev Allow minting only. Every transfer (and burn) reverts.
    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)                                                                       
    {
        address from = _ownerOf(tokenId);
        if (from != address(0)) revert Soulbound();
        return super._update(to, tokenId, auth);
    }

    function approve(address, uint256) public pure override {
        revert Soulbound();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert Soulbound();
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, AccessControl)
        returns (bool)
    {
        return interfaceId == type(IERC5192).interfaceId || super.supportsInterface(interfaceId);
    }

// ───────────────────────── Issuing ─────────────────────────

    /// @notice Issue one certificate.
    /// @param expiresAt Unix timestamp, or 0 for a certificate that never expires.
    function issue(
        address recipient,
        string calldata recipientName,
        string calldata title,
        string calldata metadataURI,
        uint64 expiresAt
    ) external onlyRole(ISSUER_ROLE) returns (uint256 tokenId) {
        tokenId = _issue(recipient, recipientName, title, metadataURI, expiresAt);
    }

    /// @notice Issue up to MAX_BATCH certificates in one transaction (e.g. a whole cohort).
    /// @return firstId The ID of the first certificate; the rest follow sequentially.
    function batchIssue(
        address[] calldata recipients,
        string[] calldata recipientNames,
        string[] calldata titles,
        string[] calldata metadataURIs,
        uint64 expiresAt
    ) external onlyRole(ISSUER_ROLE) returns (uint256 firstId) {
        uint256 n = recipients.length;
        if (n == 0 || n > MAX_BATCH) revert BatchTooLarge();
        if (recipientNames.length != n || titles.length != n || metadataURIs.length != n) {
            revert LengthMismatch();
        }
        firstId = _nextId;
        for (uint256 i = 0; i < n; ++i) {
            _issue(recipients[i], recipientNames[i], titles[i], metadataURIs[i], expiresAt);
        }
    }

    /// @notice Revoke a certificate. Only its original issuer or an admin can do this.
    /// @dev The record is kept (not burned) so verifiers can see it was revoked and why.
    function revoke(uint256 tokenId, string calldata reason) external {
        Certificate storage c = _getExisting(tokenId);
        bool isOriginalIssuer = c.issuer == msg.sender && hasRole(ISSUER_ROLE, msg.sender);
        if (!isOriginalIssuer && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotAuthorizedToRevoke();
        }
        if (c.revoked) revert AlreadyRevoked();
        c.revoked = true;
        c.revokeReason = reason;
        emit CertificateRevoked(tokenId, msg.sender, reason);
    }

//  Internals

    function _issue(
        address recipient,
        string calldata recipientName,
        string calldata title,
        string calldata metadataURI,
        uint64 expiresAt
    ) internal returns (uint256 tokenId) {
        if (recipient == address(0)) revert InvalidAddress();
        if (bytes(recipientName).length == 0 || bytes(title).length == 0) revert EmptyField();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert InvalidExpiry();

        tokenId = _nextId++;
        _certs[tokenId] = Certificate({
            recipient: recipient,
            issuer: msg.sender,
            recipientName: recipientName,
            title: title,
            metadataURI: metadataURI,
            issuedAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            revoked: false,
            revokeReason: ""
        });
        _byRecipient[recipient].push(tokenId);
        _byIssuer[msg.sender].push(tokenId);

        // _mint (not _safeMint) so multisigs and contract wallets can receive certificates
        // and no external call happens during issuance.
        _mint(recipient, tokenId);
        emit Locked(tokenId);
        emit CertificateIssued(tokenId, msg.sender, recipient, title);
    }

    /// @dev Returns a storage pointer to an existing certificate, or reverts.
    function _getExisting(uint256 tokenId) internal view returns (Certificate storage c) {
        c = _certs[tokenId];
        if (c.recipient == address(0)) revert NonexistentCertificate(tokenId);
    }

    /// @dev Status priority: NotFound > Revoked > Expired > Valid.
    function _status(Certificate memory c) internal view returns (Status) {
        if (c.recipient == address(0)) return Status.NotFound;
        if (c.revoked) return Status.Revoked;
        if (c.expiresAt != 0 && c.expiresAt <= block.timestamp) return Status.Expired;
        return Status.Valid;
    }
}