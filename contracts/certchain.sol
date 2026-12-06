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
 

//  Storage 
    mapping(uint256 => Certificate) private _certs;

    constructor(address admin) ERC721("CertChain Certificate", "CERT") {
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

   
}